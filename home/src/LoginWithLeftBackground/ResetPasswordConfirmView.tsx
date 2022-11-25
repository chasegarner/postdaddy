import {
  Button,
  Grid,
  GridItem,
  Heading,
  Input,
  Spinner,
  Stack,
  Text,
  useBreakpointValue,
  useToast,
} from "@chakra-ui/react";
import { Formik, FormikProps } from "formik";
import React from "react";
import request from "superagent";
import { getApiEndpoint, runRequest } from "../utils";
import { SignInLayout } from "./SignInLayout";
import * as Yup from "yup";
import { navigate } from "gatsby";

export function ResetPasswordConfirmView() {
  const [email, setEmail] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [valid, setValid] = React.useState<boolean | undefined>(undefined);
  const toast = useToast();
  const [searchParams, setSearchParams] = React.useState<
    URLSearchParams | undefined
  >();

  React.useEffect(() => {
    setSearchParams(new URLSearchParams(location.search));
    checkIfCodeIsValid();
  }, [valid]);

  async function checkIfCodeIsValid() {
    if (searchParams === undefined) {
      return;
    }

    const code = searchParams.get("code");

    if (code === null) {
      setValid(false);
      return;
    }

    const response = await sendRequestVerify(code);

    if (response.status === 200) {
      setValid(true);
      return;
    }
    setValid(false);
  }

  const size = useBreakpointValue({ base: "xs", md: "sm" });

  // async function submit() {
  //   setLoading(true);
  //   const response = await sendPasswordResetEmail(email);
  //   if (response.status === 200) {
  //     toast({
  //       title: 'Reset email sent',
  //       description: `Sent password reset email to ${email}!`,
  //       status: 'success',
  //       duration: 10000,
  //       isClosable: true,
  //       position: "top-right"
  //     })
  //     navigate("/login")
  //   } else {
  //     toast({
  //       title: 'Reset email not sent',
  //       description: `An error occurred sending the email.`,
  //       status: "error",
  //       duration: 10000,
  //       isClosable: true,
  //       position: "top-right"
  //     })
  //   }
  //   setLoading(false)
  // }

  if (valid === false) {
    toast({
      title: "Bad password reset code",
      description: `An error occurred sending the email.`,
      status: "error",
      duration: 10000,
      isClosable: true,
      position: "top-right",
    });
    navigate("/login");
    return null;
  }

  if (valid === undefined) {
    return (
      <SignInLayout>
        <Spinner size={"xl"} />
      </SignInLayout>
    );
  }

  return (
    <SignInLayout>
      <Stack spacing="8">
        <Stack spacing="6">
          <Stack spacing={{ base: "2", md: "3" }} textAlign="center">
            <Heading size={size}>{"Set New Password"}</Heading>
            <Text color="muted">{"Update your password here."}</Text>
          </Stack>
        </Stack>
        <Formik
          initialValues={initialState}
          validationSchema={PasswordChangeSchema}
          onSubmit={async (values) => {}}
        >
          {(formik) => (
            // <DialogBox
            //   title="Change Password"
            //   isOpen={props.isOpen}
            //   onClose={() => {
            //     formik.resetForm();
            //     props.onClose();
            //   }}
            // okButtonAction={}
            //   awaiting={awaiting}
            //   okButtonProps={{ isDisabled: !formik.dirty || !formik.isValid }}
            //   trapFocus={false}
            // >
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
              <Button
                isDisabled={!formik.dirty || !formik.isValid}
                loadingText="Resetting password..."
                isLoading={loading}
                onClick={async () => {
                  if (searchParams === undefined) {
                    return;
                  }
                  setLoading(true);
                  const response = await changePassword(
                    searchParams.get("code")!,
                    formik.values["newPassword"]
                  );
                  if (response.status === 200) {
                    formik.resetForm();
                    toast({
                      title: "Password successfully reset!",
                      description: `Log in with your new password.`,
                      status: "success",
                      duration: 10000,
                      isClosable: true,
                      position: "top-right",
                    });
                    navigate("/login");
                  } else {
                    toast({
                      title: "Failed to reset password.",
                      description: `An error occurred.`,
                      status: "error",
                      duration: 10000,
                      isClosable: true,
                      position: "top-right",
                    });
                  }
                  setLoading(false);
                }}
                variant="solid"
                colorScheme={"blue"}
              >
                Reset Password
              </Button>
            </form>
            // </DialogBox>
          )}
        </Formik>
      </Stack>
    </SignInLayout>
  );
}

function showError(formik: FormikProps<ChangePasswordState>) {
  if (formik.touched.newPassword && formik.errors.newPassword) {
    return formik.errors.newPassword;
  } else if (
    formik.touched.confirmNewPassword &&
    formik.errors.confirmNewPassword
  ) {
    return formik.errors.confirmNewPassword;
  }
  return undefined;
}

async function sendRequestVerify(code: string) {
  const req = request
    .get(getApiEndpoint(`reset-password/verify`))
    .withCredentials()
    .query({
      code,
    });
  return await runRequest(req);
}

export const PasswordChangeSchema = Yup.object().shape({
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

async function changePassword(code: string, newPassword: string) {
  const req = request
    .post(getApiEndpoint("reset-password/confirm"))
    .withCredentials()
    .send({
      code,
      new_password: newPassword,
    });
  return await runRequest(req);
}

export interface ChangePasswordState
  extends Yup.InferType<typeof PasswordChangeSchema> {}

const initialState: ChangePasswordState = {
  newPassword: "",
  confirmNewPassword: "",
} as const;
