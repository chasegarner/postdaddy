import { FormControl, FormErrorMessage, FormLabel } from "@chakra-ui/react";
import React from "react";
import { RedditAccountSelect } from "../../../components/RedditSelect";
import { FormikType } from "../shared";
import { useApplicationContext } from "../../../context/UserInfoContext";

interface Props {
  formik: FormikType;
  changeContext: (
    account: string,
    subreddit: string,
    formik: FormikType,
  ) => void;
  subredditLoading: boolean;
  showAddNewAccount: boolean;
  highlightEmpty?: boolean;
  mode: "label" | "placeholder";
}

export function FormRedditAccountSelect(props: Props) {
  const appContext = useApplicationContext();

  const fieldValue = props.formik.values.account.trim();
  const accountIsConnected =
    fieldValue === "" ||
    appContext.context.reddit.accounts.find(
      (item) => item.username.toLowerCase() === fieldValue?.toLowerCase(),
    );

  const fieldTouched = props.formik.touched.account;
  const fieldError = props.formik.errors.account;

  const invalidEmpty =
    (fieldTouched || props.highlightEmpty) && fieldValue === "";
  const hasError = fieldTouched && fieldError !== undefined;
  const isInvalid = invalidEmpty || hasError || !accountIsConnected;

  return (
    <FormControl isInvalid={isInvalid}>
      {props.mode === "label" && (
        <FormLabel htmlFor="account" userSelect="none">
          Reddit Account
        </FormLabel>
      )}
      <RedditAccountSelect
        onChangeCallback={async (account) => {
          await props.formik.setFieldValue("account", account, true);
          await props.formik.setFieldTouched("account", true);
          props.changeContext(
            account,
            props.formik.values.subreddit,
            props.formik,
          );
        }}
        selectProps={{
          placeholder: "Select Reddit account",
          backgroundColor: "bg-surface",
          isInvalid,
        }}
        showAddNewAccount={props.showAddNewAccount}
        value={props.formik.values.account}
      />
      <FormErrorMessage>
        {props.formik.errors.account as string}
      </FormErrorMessage>
    </FormControl>
  );
}
