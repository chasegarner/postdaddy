import {
  Alert,
  AlertIcon,
  Button,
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
import { FaFacebook } from "react-icons/fa";
import { GoogleIcon } from "./ProviderIcons";
import { CompoundDivider } from "../components/CompoundDivider";
import { LoadingView } from "../components/LoadingView";
import { PasswordInput } from "../components/PasswordInput";
import { LoginErrorType, loginFailedMessagesEnUs } from "../model";
import {
  getApiEndpoint,
  redirectToMainApp,
  storeCredentialsIfLocalhost,
} from "../utils";
import { SocialLoginButton } from "./SocialLoginButton";

export const SignUpForm = (props: StackProps) => {
  const [email, changeEmail] = React.useState("");
  const [password, changePassword] = React.useState("");
  const [signUpLoading, setSignUpLoading] = useBoolean(false);
  const [loginSuccess, setLoginSuccess] = useBoolean(false);
  const [loginErrorMessage, _setLoginErrorMessage] = React.useState<
    string | undefined
  >();

  const borderColor = "blackAlpha.500";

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

  const breakpointSize = useBreakpointValue(
    { base: "xs", md: "sm" },
    { fallback: "md" }
  );

  if (loginSuccess) {
    return <LoadingView />;
  }

  return (
    <Stack spacing="8" {...props}>
      <Stack spacing="3">
        <Heading size={breakpointSize}>{"Sign up"}</Heading>
        <HStack spacing="2">
          <Text color="muted">{"Already have an account?"}</Text>
          <Button as={Link} to="/login" variant="link" colorScheme="blue">
            {"Log in"}
          </Button>
        </HStack>
      </Stack>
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
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck="false"
            borderColor={borderColor}
            isDisabled={signUpLoading}
            id="email"
            value={email}
            onChange={(f) => changeEmail(f.target.value)}
            placeholder="Enter your email"
            type="email"
            size={"lg"}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                signUpEvent();
              }
            }}
          />
        </FormControl>
        <FormControl>
          <FormLabel htmlFor="password">{"Password"}</FormLabel>
          <PasswordInput
            borderColor={borderColor}
            id="password"
            value={password}
            isDisabled={signUpLoading}
            onChange={(f) => changePassword(f.target.value)}
            placeholder="8 characters or more"
            size="lg"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                signUpEvent();
              }
            }}
          />
        </FormControl>
      </Stack>
      <Button
        loadingText="Signing up..."
        isLoading={signUpLoading}
        onClick={signUpEvent}
        variant="solid"
        colorScheme={"blue"}
        size="lg"
      >
        Sign up
      </Button>
      <CompoundDivider text="or" />
      <Stack spacing={4}>
        <SocialLoginButton
          variant={"outline"}
          borderColor={borderColor}
          leftIcon={<GoogleIcon />}
          size="lg"
          serviceName="google"
          text="Sign in with Google"
          onError={(error) => setLoginErrorMessage(error)}
        />
        <SocialLoginButton
          variant={"outline"}
          borderColor={borderColor}
          leftIcon={<FaFacebook fill="#1877F2" />}
          size="lg"
          serviceName="facebook"
          text="Sign in with Facebook"
          onError={(error) => setLoginErrorMessage(error)}
        />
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
