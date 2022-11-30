import {
  Alert,
  AlertIcon,
  Button,
  Divider,
  FormControl,
  FormLabel,
  Heading,
  HStack,
  Input,
  Stack,
  Text,
  useBoolean,
} from "@chakra-ui/react";
import axios, { AxiosError } from "axios";
import { Link } from "gatsby";
import * as React from "react";
import { FaApple, FaFacebook } from "react-icons/fa";
import { LoadingView } from "../components/LoadingView";
import { PasswordInput } from "../components/PasswordInput";
import { LoginErrorType, loginFailedMessagesEnUs } from "../model";
import {
  getApiEndpoint,
  redirectToMainApp,
  storeCredentialsIfLocalhost,
} from "../utils";
import { GoogleIcon } from "./ProviderIcons";
import { SocialLoginButton } from "./SocialLoginButton";

export const SignInForm = () => {
  const [email, changeEmail] = React.useState("");
  const [password, changePassword] = React.useState("");
  const [signUpLoading, setSignUpLoading] = useBoolean(false);
  const [loginSuccess, setLoginSuccess] = useBoolean(false);
  const [loginErrorMessage, _setLoginErrorMessage] = React.useState<
    string | undefined
  >();
  const borderColor = "blackAlpha.500";

  React.useEffect(() => {
    _setLoginErrorMessage(getQueryParam("message"));
  }, []);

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

  const signInEvent = () => {
    setLoginErrorMessage(undefined);
    signIn(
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

  if (loginSuccess) {
    return <LoadingView />;
  }

  return (
    <Stack spacing="8">
      <Heading size={"sm"}>{"Sign in"}</Heading>
      {loginErrorMessage && (
        <Alert status="warning" variant="left-accent">
          <AlertIcon />
          {loginErrorMessage}
        </Alert>
      )}
      <Stack spacing="5">
        <FormControl>
          <FormLabel htmlFor="email">{"Email Address"}</FormLabel>
          <Input
            borderColor={borderColor}
            isDisabled={signUpLoading}
            id="email"
            value={email}
            size="lg"
            onChange={(f) => changeEmail(f.target.value)}
            placeholder="Enter your email"
            type="email"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                signInEvent();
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
                signInEvent();
              }
            }}
          />
        </FormControl>
      </Stack>
      <Stack spacing="4">
        <Button
          loadingText="Signing in..."
          isLoading={signUpLoading}
          onClick={() => signInEvent()}
          variant="solid"
          colorScheme={"blue"}
          size="lg"
        >
          Sign in
        </Button>
        <HStack justify="space-between">
          <Button
            as={Link}
            to="/sign-up"
            variant="link"
            colorScheme="blue"
            size="sm"
          >
            {"Create an account"}
          </Button>
          <Button
            variant="link"
            colorScheme="blue"
            size="sm"
            as={Link}
            to={"/reset-password"}
          >
            {"Forgot password"}
          </Button>
        </HStack>
      </Stack>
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
        <SocialLoginButton
          variant={"outline"}
          borderColor={borderColor}
          leftIcon={<FaApple />}
          size="lg"
          serviceName="apple"
          text="Sign in with Apple"
          onError={(error) => setLoginErrorMessage(error)}
        />
      </Stack>
    </Stack>
  );
};

async function signIn(
  email: string,
  password: string,
  onSuccess: () => void,
  onFail: (error: LoginErrorType) => void
) {
  try {
    const result = await axios.post(
      getApiEndpoint("login"),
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
      onFail(error.response.data);
    } else {
      onFail({
        type: "code",
        error: "UNKNOWN",
      });
    }
  }
}

interface CompoundDividerProps {
  text: string;
}

function CompoundDivider(props: CompoundDividerProps) {
  return (
    <HStack>
      <Divider />
      <Text fontSize={"sm"} color={"gray.500"}>
        {props.text}
      </Text>
      <Divider />
    </HStack>
  );
}

function getQueryParam(paramName: string) {
  const param = new URLSearchParams(location.search).get(paramName);
  window.history.replaceState(null, "", window.location.pathname);
  return param === null ? undefined : param;
}
