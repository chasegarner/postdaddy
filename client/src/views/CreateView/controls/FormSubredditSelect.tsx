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
  lastSubreddit: string;
}

export function FormSubredditSelect(props: Props) {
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
      <InputGroup>
        <InputLeftAddon>r/</InputLeftAddon>
        <Input
          id="subreddit"
          isRequired={true}
          {...props.formik.getFieldProps("subreddit")}
          onBlur={(event) => {
            if (event.target.value.trim() !== props.lastSubreddit) {
              props.changeContext(
                props.formik.values.account,
                event.target.value,
                props.formik
              );
            }
            props.formik.getFieldProps("subreddit").onBlur(event);
          }}
          onChange={(event) => {
            props.clearSubredditError();
            props.formik.getFieldProps("subreddit").onChange(event);
          }}
        />
        {props.subredditLoading && <InputRightElement children={<Spinner />} />}
      </InputGroup>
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
