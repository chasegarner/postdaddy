import { FormControl, FormLabel } from "@chakra-ui/react";
import React from "react";
import { RedditAccountSelect } from "../../../components/RedditSelect";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
  changeContext: (
    account: string,
    subreddit: string,
    formik: FormikType
  ) => void;
  subredditLoading: boolean;
}

export function FormRedditAccountSelect(props: Props) {
  return (
    <FormControl>
      <FormLabel htmlFor="account">Reddit Account</FormLabel>
      <RedditAccountSelect
        onChangeCallback={(account) => {
          props.formik.setFieldValue("account", account, true);
          props.changeContext(
            account,
            props.formik.values.subreddit,
            props.formik
          );
        }}
        value={props.formik.values.account}
        showAddNewAccount={true}
        selectProps={{
          placeholder: "Select Reddit account",
          backgroundColor: "bg-surface",
          isDisabled: props.subredditLoading,
          isInvalid:
            props.formik.touched.account &&
            props.formik.errors.account !== undefined,
        }}
      />
    </FormControl>
  );
}
