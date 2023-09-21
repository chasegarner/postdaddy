import { Grid, GridItem, Input, Text, useToast } from "@chakra-ui/react";
import React from "react";
import DialogBox from "../../components/DialogBox";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import { Formik, FormikProps } from "formik";
import * as Yup from "yup";
import { updatePassword } from "../../api/user";
import { useActionModal } from "../../components/ActionDialog";
import { useApplicationContext } from "../../context/UserInfoContext";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export function ChangePasswordDialog(props: Props) {
  const toast = useToast();
  const [awaiting, setAwaiting] = React.useState(false);
  const applicationContext = useApplicationContext();
  const { showError } = useActionModal();

  return (
    <Formik
      initialValues={initialState}
      onSubmit={async (_values) => {}}
      validationSchema={PasswordChangeSchema}
    >
      {(formik) => (
        <DialogBox
          awaiting={awaiting}
          isOpen={props.isOpen}
          okButtonAction={async () => {
            setAwaiting(true);
            const [succeeded, response] = await updatePassword(
              formik.values["oldPassword"],
              formik.values["newPassword"],
            );
            if (succeeded) {
              generateNotification(
                {
                  title: "Password Updated",
                  description: "Password was updated successfully.",
                  type: NotificationType.Success,
                  hasClose: true,
                },
                toast,
              );
              props.onClose();
              formik.resetForm();
            } else {
              showError("Password Change Error", response, applicationContext);
            }
            setAwaiting(false);
          }}
          okButtonProps={{ isDisabled: !formik.dirty || !formik.isValid }}
          onClose={() => {
            formik.resetForm();
            props.onClose();
          }}
          title="Change Password"
          trapFocus={false}
        >
          <form>
            <Grid
              alignItems="center"
              columnGap="10"
              rowGap="2"
              templateColumns="1fr 4fr"
            >
              <GridItem>
                <Text
                  as="label"
                  color="emphasized"
                  fontSize="sm"
                  fontWeight="medium"
                  htmlFor="old-password"
                  whiteSpace="nowrap"
                >
                  Old Password
                </Text>
              </GridItem>
              <GridItem>
                <Input
                  autoComplete="current-password"
                  id="old-password"
                  type="password"
                  {...formik.getFieldProps("oldPassword")}
                />
              </GridItem>
              <GridItem>
                <Text
                  as="label"
                  color="emphasized"
                  fontSize="sm"
                  fontWeight="medium"
                  htmlFor="new-password"
                  whiteSpace="nowrap"
                >
                  New Password
                </Text>
              </GridItem>
              <GridItem>
                <Input
                  autoComplete="new-password"
                  id="new-password"
                  // @ts-ignore
                  passwordrules="minlength: 8; maxlength: 255;"
                  type="password"
                  {...formik.getFieldProps("newPassword")}
                />
              </GridItem>
              <GridItem>
                <Text
                  as="label"
                  color="emphasized"
                  fontSize="sm"
                  fontWeight="medium"
                  htmlFor="confirm-password"
                  whiteSpace="nowrap"
                >
                  Confirm Password
                </Text>
              </GridItem>
              <GridItem>
                <Input
                  autoComplete="new-password"
                  id="confirm-password"
                  type="password"
                  {...formik.getFieldProps("confirmNewPassword")}
                />
              </GridItem>
            </Grid>
            <Text color="red.400" fontSize="xs" mt="2">
              {!formik.isValid && getFormikError(formik)}
            </Text>
          </form>
        </DialogBox>
      )}
    </Formik>
  );
}

export const PasswordChangeSchema = Yup.object().shape({
  oldPassword: Yup.string()
    .min(8, "Old password is invalid")
    .required("Old password is required"),
  newPassword: Yup.string()
    .min(8, "Passwords must be at least 8 characters long")
    .required("New password is required"),
  confirmNewPassword: Yup.string()
    .required()
    .when("newPassword", ([newPassword], schema) =>
      schema.test({
        test: (confirmNewPassword) => confirmNewPassword === newPassword,
        message: "Passwords don't match",
      }),
    ),
});

function getFormikError(formik: FormikProps<ChangePasswordState>) {
  if (formik.touched.oldPassword && formik.errors.oldPassword) {
    return formik.errors.oldPassword;
  } else if (formik.touched.newPassword && formik.errors.newPassword) {
    return formik.errors.newPassword;
  } else if (
    formik.touched.confirmNewPassword &&
    formik.errors.confirmNewPassword
  ) {
    return formik.errors.confirmNewPassword;
  }
  return undefined;
}

export interface ChangePasswordState
  extends Yup.InferType<typeof PasswordChangeSchema> {}

const initialState: ChangePasswordState = {
  oldPassword: "",
  newPassword: "",
  confirmNewPassword: "",
} as const;
