import {
  Button,
  Center,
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
import { getApiEndpoint, runRequest } from "../utils";
import * as Yup from "yup";
import { navigate } from "gatsby";
import axios from "axios";
import { SignInLayout } from "./SignInLayout";
import { PasswordInput } from "../components/PasswordInput";

export function ResetPasswordConfirmView() {
  const [email, setEmail] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [valid, setValid] = React.useState<boolean | undefined>(undefined);
  const toast = useToast();

  React.useEffect(() => {
    checkIfCodeIsValid();
  }, [valid]);

  async function checkIfCodeIsValid() {
    const searchParams = new URLSearchParams(location.search);

    if (searchParams === undefined) {
      return;
    }

    const code = searchParams.get("code");

    if (code === null) {
      setValid(false);
      return;
    }

    const response = await sendRequestVerify(code);

    if (response && response.status === 200) {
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
      <SignInLayout hidePanel={true}>
        <Center flex="1">
          <Spinner size={"xl"} />
        </Center>
      </SignInLayout>
    );
  }

  return (
    <SignInLayout hidePanel={true}>
      <Center>
        <Stack spacing="8">
          <Stack spacing="3">
            <Heading size={"sm"}>{"Set New Password"}</Heading>
            <Text color="muted">
              Update your PostDaddy password. Must be at least 8 characters
              long.
            </Text>
          </Stack>
          <Formik
            initialValues={initialState}
            validationSchema={PasswordChangeSchema}
            onSubmit={async (values) => {}}
          >
            {(formik) => (
              <form>
                <Grid
                  mb="6"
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
                    <PasswordInput
                      id="new-password"
                      // @ts-ignore
                      passwordrules="minlength: 8; maxlength: 255;"
                      autoComplete="new-password"
                      size="lg"
                      {...formik.getFieldProps("newPassword")}
                    />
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
                      size="lg"
                      {...formik.getFieldProps("confirmNewPassword")}
                    ></Input>
                  </GridItem>
                </Grid>
                <Button
                  isDisabled={!formik.dirty || !formik.isValid}
                  loadingText="Resetting password..."
                  isLoading={loading}
                  width={"100%"}
                  onClick={async () => {
                    const code = new URLSearchParams(location.search).get(
                      "code"
                    );
                    if (code === null) {
                      return;
                    }
                    setLoading(true);
                    const response = await changePassword(
                      code,
                      formik.values["newPassword"]
                    );
                    if (response && response.status === 200) {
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
                <Text mt="2" color={"red.400"} fontSize={"xs"}>
                  {!formik.isValid && showError(formik)}
                </Text>
              </form>
            )}
          </Formik>
        </Stack>
      </Center>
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
  const req = axios.get(getApiEndpoint(`reset-password/verify`), {
    withCredentials: true,
    params: { code },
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
  const req = axios.post(
    getApiEndpoint("reset-password/confirm"),
    {
      code,
      new_password: newPassword,
    },
    {
      withCredentials: true,
    }
  );
  return await runRequest(req);
}

export interface ChangePasswordState
  extends Yup.InferType<typeof PasswordChangeSchema> {}

const initialState: ChangePasswordState = {
  newPassword: "",
  confirmNewPassword: "",
} as const;
