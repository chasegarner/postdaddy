import {
  FormControl,
  FormErrorMessage,
  FormLabel,
  Input,
  InputGroup,
  InputLeftAddon,
  InputRightElement,
  Spinner,
} from "@chakra-ui/react";
import React from "react";
import { SubredditAutoCompleteInput } from "../../../components/SubredditAutoCompleteDropdown";
import { useUserInfo } from "../../../context/UserInfoContext";
import { SubredditAccessError } from "../../../model/validation";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
  subredditLoading: boolean;
  changeContext: (
    account: string,
    subreddit: string,
    formik: FormikType
  ) => void;
  subredditError: SubredditAccessError | undefined;
  clearSubredditError: () => void;
  lastSubreddit: string | undefined;
}

export function FormSubredditSelect(props: Props) {
  const userInfo = useUserInfo();

  return (
    <FormControl
      isInvalid={
        props.formik.touched.subreddit === true &&
        (props.formik.errors.subreddit !== undefined ||
          props.subredditError !== undefined)
      }
      isDisabled={props.subredditLoading} // TODO: isReadOnly doesn't work for some reason
    >
      <FormLabel htmlFor="subreddit">Subreddit</FormLabel>
      <SubredditAutoCompleteInput
        isLoading={props.subredditLoading}
        submitOnBlur={true}
        initialValue={props.formik.values.subreddit}
        showNsfw={
          userInfo.state.userInfo.settings?.show_nsfw_in_autocomplete ?? true
        }
        onChange={async (value) => {
          props.clearSubredditError();
          await props.formik.setFieldValue("subreddit", value);
        }}
        onSubmit={async (value) => {
          if (value.trim() !== props.lastSubreddit) {
            props.changeContext(
              props.formik.values.account,
              value,
              props.formik
            );
          }
          await props.formik.setFieldValue("subreddit", value);
          props.formik.setTouched({ ...props.formik.touched, subreddit: true });
        }}
      />
      <FormErrorMessage>
        {props.formik.errors.subreddit ||
          (props.subredditError !== undefined
            ? subredditErrorToSupport[props.subredditError.reason]
            : undefined)}
      </FormErrorMessage>
    </FormControl>
  );
}

const subredditErrorToSupport: Record<SubredditAccessError["reason"], string> =
  {
    banned: "This subreddit has been banned.",
    private: "This subreddit is private or quarantined.",
    noexist: "This subreddit does not exist.",
    user: "Cannot post to another user's personal subreddit.",
  };
