import {
  Alert,
  AlertIcon,
  Button,
  Checkbox,
  FormControl,
  FormLabel,
  Heading,
  HStack,
  Input,
  Stack,
  StackProps,
  Text,
  useBoolean,
  useBreakpointValue,
} from "@chakra-ui/react";
import axios, { AxiosError } from "axios";
import { Link } from "gatsby";
import * as React from "react";
import { LoadingView } from "../components/LoadingView";
import { LoginErrorType, loginFailedMessagesEnUs, LoginStatus } from "../model";
import {
  getApiEndpoint,
  redirectToMainApp,
  storeCredentialsIfLocalhost,
} from "../utils";
import { LogoIcon } from "./Logo";

export const SignUpForm = (props: StackProps) => {
  const isMobile = useBreakpointValue({ base: true, md: false });
  const [name, changeName] = React.useState("");
  const [email, changeEmail] = React.useState("");
  const [password, changePassword] = React.useState("");
  const [signUpLoading, setSignUpLoading] = useBoolean(false);
  const [loginSuccess, setLoginSuccess] = useBoolean(false);
  const [loginErrorMessage, _setLoginErrorMessage] = React.useState<
    string | undefined
  >();

  function setLoginErrorMessage(error: LoginErrorType | undefined) {
    if (error === undefined) {
      _setLoginErrorMessage(undefined);
    } else {
      _setLoginErrorMessage(
        error.type === "code"
          ? loginFailedMessagesEnUs[error.error]
          : error.error
      );
    }
  }

  const signUpEvent = () => {
    setLoginErrorMessage(undefined);
    createUser(
      email,
      password,
      () => {
        setSignUpLoading.off();
        setLoginSuccess.on();
      },
      (error) => {
        setSignUpLoading.off();
        setLoginErrorMessage(error);
      }
    );
    setSignUpLoading.on();
  };

  const breakpointSize = useBreakpointValue({ base: "xs", md: "sm" });

  if (loginSuccess) {
    return <LoadingView />;
  }

  return (
    <Stack spacing="8" {...props}>
      <Stack spacing="6">
        {isMobile && <LogoIcon />}
        <Stack spacing={{ base: "2", md: "3" }} textAlign="center">
          <Heading size={breakpointSize}>{"Sign up for an account"}</Heading>
          <HStack spacing="1" justify="center">
            <Text color="muted">{"Already have an account?"}</Text>
            <Button as={Link} to="/login" variant="link" colorScheme="blue">
              {"Log in"}
            </Button>
          </HStack>
        </Stack>
      </Stack>
      <Stack spacing="6">
        <Stack spacing="5">
          {loginErrorMessage && (
            <Alert status="warning" variant="left-accent">
              <AlertIcon />
              {loginErrorMessage}
            </Alert>
          )}
          <FormControl>
            <FormLabel htmlFor="email">{"Email"}</FormLabel>
            <Input
              isDisabled={signUpLoading}
              id="email"
              value={email}
              onChange={(f) => changeEmail(f.target.value)}
              placeholder="Enter your email"
              type="email"
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  signUpEvent();
                }
              }}
            />
          </FormControl>
          <FormControl>
            <FormLabel htmlFor="password">{"Password"}</FormLabel>
            <Input
              id="password"
              value={password}
              isDisabled={signUpLoading}
              onChange={(f) => changePassword(f.target.value)}
              placeholder="********"
              type="password"
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  signUpEvent();
                }
              }}
            />
          </FormControl>
        </Stack>
        <HStack justify="space-between">
          {/* <Checkbox isDisabled={signUpLoading} defaultIsChecked>
            {"Remember me"}
          </Checkbox> */}
        </HStack>
        <Stack spacing="4">
          <Button
            isDisabled={email.trim() === "" || password === ""}
            loadingText="Signing up..."
            isLoading={signUpLoading}
            onClick={signUpEvent}
            variant="solid"
            colorScheme={"blue"}
          >
            Sign up
          </Button>
          {/* <Button variant="secondary" leftIcon={<GoogleIcon boxSize="5" />} iconSpacing="3">
            Sign in with Google
          </Button> */}
        </Stack>
      </Stack>
    </Stack>
  );
};

async function createUser(
  email: string,
  password: string,
  onSuccess: () => void,
  onFail: (error: LoginErrorType) => void
) {
  try {
    const result = await axios.post(
      getApiEndpoint("sign-up"),
      {
        username: email,
        password: password,
      },
      {
        withCredentials: true,
      }
    );
    if (result.status === 200) {
      onSuccess();
      storeCredentialsIfLocalhost(result);
      redirectToMainApp();
    }
  } catch (e: any) {
    const error = e as AxiosError<LoginErrorType>;
    if (error.response) {
      const errorCode = error.response.data;
      onFail(errorCode);
    } else {
      onFail({
        type: "code",
        error: "UNKNOWN",
      });
    }
  }
}
