import { Grid, GridItem, Input, Text, useToast } from "@chakra-ui/react";
import React from "react";
import DialogBox from "../../components/DialogBox";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import { runPostRequest } from "../../utils";
import { Formik, FormikProps } from "formik";
import * as Yup from "yup";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export function ChangePasswordDialog(props: Props) {
  const toast = useToast();
  const [awaiting, setAwaiting] = React.useState(false);

  async function updatePassword(oldPassword: string, newPassword: string) {
    const response = await runPostRequest(
      `https://api.${SERVICE_URL}/v1/user/password/update`,
      {
        old_password: oldPassword,
        new_password: newPassword,
      }
    );
    if (response.statusCode === 200) {
      generateNotification(
        {
          title: "Password Updated",
          description: "Password was updated successfully.",
          type: NotificationType.Success,
          hasClose: true,
        },
        toast
      );
      return true;
    } else {
      alert(response.body["error"]);
      return false;
    }
  }

  return (
    <Formik
      initialValues={initialState}
      validationSchema={PasswordChangeSchema}
      onSubmit={async (values) => console.log(values)}
    >
      {(formik) => (
        <DialogBox
          title="Change Password"
          isOpen={props.isOpen}
          onClose={() => {
            formik.resetForm();
            props.onClose();
          }}
          okButtonAction={async () => {
            setAwaiting(true);
            const result = await updatePassword(
              formik.values["oldPassword"],
              formik.values["newPassword"]
            );
            if (result) {
              props.onClose();
              formik.resetForm();
            }
            setAwaiting(false);
          }}
          awaiting={awaiting}
          okButtonProps={{ isDisabled: !formik.dirty || !formik.isValid }}
          trapFocus={false}
        >
          <form>
            <Grid
              alignItems={"center"}
              columnGap={"10"}
              rowGap={"2"}
              templateColumns={"1fr 4fr"}
            >
              <GridItem>
                <Text
                  as={"label"}
                  htmlFor="old-password"
                  whiteSpace={"nowrap"}
                  fontSize={"sm"}
                  color="emphasized"
                  fontWeight="medium"
                >
                  Old Password
                </Text>
              </GridItem>
              <GridItem>
                <Input
                  id="old-password"
                  type={"password"}
                  autoComplete="current-password"
                  {...formik.getFieldProps("oldPassword")}
                ></Input>
              </GridItem>
              <GridItem>
                <Text
                  as={"label"}
                  htmlFor="new-password"
                  whiteSpace={"nowrap"}
                  fontSize={"sm"}
                  color="emphasized"
                  fontWeight="medium"
                >
                  New Password
                </Text>
              </GridItem>
              <GridItem>
                <Input
                  id="new-password"
                  type={"password"}
                  // @ts-ignore
                  passwordrules="minlength: 8; maxlength: 255;"
                  autoComplete="new-password"
                  {...formik.getFieldProps("newPassword")}
                ></Input>
              </GridItem>
              <GridItem>
                <Text
                  as={"label"}
                  htmlFor="confirm-password"
                  whiteSpace={"nowrap"}
                  fontSize={"sm"}
                  color="emphasized"
                  fontWeight="medium"
                >
                  Confirm Password
                </Text>
              </GridItem>
              <GridItem>
                <Input
                  id="confirm-password"
                  type={"password"}
                  autoComplete="new-password"
                  {...formik.getFieldProps("confirmNewPassword")}
                ></Input>
              </GridItem>
            </Grid>
            <Text mt="2" color={"red.400"} fontSize={"xs"}>
              {!formik.isValid && showError(formik)}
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
    .when("newPassword", ([newPassword], schema) => {
      return schema.test({
        test: (confirmNewPassword) => confirmNewPassword === newPassword,
        message: "Passwords don't match",
      });
    }),
});

function showError(formik: FormikProps<ChangePasswordState>) {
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
