import { FormControl, FormErrorMessage, FormLabel } from "@chakra-ui/react";
import React from "react";
import { RedditAccountSelect } from "../../../components/RedditSelect";
import { useApplicationContext } from "../../../context/UserInfoContext";
import { FormikProps } from "formik";
import { CreateStandalonePostState } from "../../../model/standalone";

type FormikWithAccountField = Pick<CreateStandalonePostState, "account">;

interface Props<T extends FormikWithAccountField> {
  formik: FormikProps<T>;
  showAddNewAccount: boolean;
  highlightEmpty?: boolean;
  mode: "label" | "placeholder";
}

export function FormRedditAccountSelect<T extends FormikWithAccountField>(
  props: Props<T>,
) {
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
