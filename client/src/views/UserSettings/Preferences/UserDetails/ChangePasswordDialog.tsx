import { Grid, GridItem, Input, Text, useToast } from "@chakra-ui/react";
import React from "react";
import DialogBox from "../../../../components/DialogBox";
import {
  showNotification,
  NotificationType,
} from "../../../../context/NotificationContext";
import { Formik, FormikProps } from "formik";
import * as Yup from "yup";
import { updatePassword } from "../../../../api/user";
import { useActionModal } from "../../../../components/ActionDialog";
import { useApplicationContext } from "../../../../context/UserInfoContext";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export function ChangePasswordDialog(props: Props) {
  const toast = useToast();
  const [awaiting, setAwaiting] = React.useState(false);
  const oldPasswordFieldRef = React.useRef<HTMLInputElement>(null);
  const applicationContext = useApplicationContext();
  const { showError } = useActionModal();

  return (
    <Formik
      initialValues={initialState}
      onSubmit={async (_values) => {}}
      validationSchema={PasswordChangeSchema}
    >
      {(formik) => {
        const changePassword = async () => {
          setAwaiting(true);
          const [succeeded, response] = await updatePassword(
            formik.values["oldPassword"],
            formik.values["newPassword"],
          );
          if (succeeded) {
            showNotification(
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
            showError("Error", response, applicationContext);
          }
          setAwaiting(false);
        };

        const inputValid = formik.dirty && formik.isValid;

        return (
          <DialogBox
            awaiting={awaiting}
            isOpen={props.isOpen}
            okButtonAction={changePassword}
            okButtonProps={{ isDisabled: !inputValid }}
            onClose={() => {
              formik.resetForm();
              props.onClose();
            }}
            title="Change Password"
            modalProps={{ initialFocusRef: oldPasswordFieldRef }}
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
                    ref={oldPasswordFieldRef}
                    autoComplete="current-password"
                    id="old-password"
                    type="password"
                    onKeyDown={(e) => {
                      if (!inputValid) {
                        return;
                      }
                      if (e.key === "Enter") {
                        changePassword();
                      }
                    }}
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
                    onKeyDown={(e) => {
                      if (!inputValid) {
                        return;
                      }
                      if (e.key === "Enter") {
                        changePassword();
                      }
                    }}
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
                    onKeyDown={(e) => {
                      if (!inputValid) {
                        return;
                      }
                      if (e.key === "Enter") {
                        changePassword();
                      }
                    }}
                    {...formik.getFieldProps("confirmNewPassword")}
                  />
                </GridItem>
              </Grid>
              <Text color="red.400" fontSize="xs" mt="2">
                {!formik.isValid && getFormikError(formik)}
              </Text>
            </form>
          </DialogBox>
        );
      }}
    </Formik>
  );
}

export const PasswordChangeSchema = Yup.object().shape({
  oldPassword: Yup.string()
    .min(8, "Old password is invalid")
    .required("Your old password is required"),
  newPassword: Yup.string()
    .min(8, "Passwords must be at least 8 characters long")
    .required("Your new password is required"),
  confirmNewPassword: Yup.string()
    .required("You must confirm your new password")
    .when("newPassword", ([newPassword], schema) =>
      schema.test({
        test: (confirmNewPassword) => confirmNewPassword === newPassword,
        message: "Your new password doesn't match your confirmed password",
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
