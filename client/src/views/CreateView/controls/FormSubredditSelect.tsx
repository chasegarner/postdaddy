import { FormControl, FormErrorMessage, FormLabel } from "@chakra-ui/react";
import React from "react";
import { SubredditAutoCompleteInput } from "../../../components/SubredditAutoCompleteDropdown";
import { useApplicationData } from "../../../context/ApplicationStateContext";
import { SubredditAccessError } from "../../../model/validation";
import { CreateStandalonePostState } from "../../../model/standalone";
import { FormikProps } from "formik";

type FormikWithSubredditFields = Pick<
  CreateStandalonePostState,
  "subreddit" | "stagedSubreddit"
>;

interface Props<T extends FormikWithSubredditFields> {
  formik: FormikProps<T>;
  subredditLoading: boolean;
  subredditError: SubredditAccessError | undefined;
  mode: "label" | "placeholder";
}

export function FormSubredditSelect<T extends FormikWithSubredditFields>(
  props: Props<T>,
) {
  const settings = useApplicationData().user.settings;

  return (
    <FormControl
      isInvalid={
        props.formik.touched.subreddit === true &&
        (props.formik.errors.subreddit !== undefined ||
          props.subredditError !== undefined)
      }
      zIndex={2}
    >
      {props.mode === "label" && (
        <FormLabel htmlFor="subreddit" userSelect="none">
          Subreddit
        </FormLabel>
      )}
      <SubredditAutoCompleteInput
        isLoading={props.subredditLoading}
        onChange={async (value) => {
          await props.formik.setFieldValue("stagedSubreddit", value);
        }}
        onSubmit={async (value) => {
          await props.formik.setFieldValue(
            "subreddit",
            value.trim().toLocaleLowerCase(),
          );
          props.formik.setTouched({ ...props.formik.touched, subreddit: true });
        }}
        showNsfw={settings.show_nsfw_in_autocomplete}
        submitOnBlur
        value={props.formik.values.stagedSubreddit}
        placeholder={props.mode === "placeholder" ? "Subreddit" : undefined}
      />
      <FormErrorMessage>
        {(props.formik.errors.subreddit as string) ||
          (props.subredditError === undefined
            ? undefined
            : subredditErrorToSupport[props.subredditError])}
      </FormErrorMessage>
    </FormControl>
  );
}

const subredditErrorToSupport: Record<SubredditAccessError, string> = {
  banned: "This subreddit has been banned.",
  private: "This subreddit is private.",
  quarantined: "This subreddit is quarantined.",
  no_exist: "This subreddit does not exist.",
  user: "Cannot post to another user's profile page.",
  reddit_error: "Error loading Subreddit rules. Reddit is probably down.",
  other: "An error occurred while getting subreddit rules.",
};
