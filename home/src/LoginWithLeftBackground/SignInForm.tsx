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
  StackProps,
  Text,
  useBoolean,
  useBreakpointValue,
} from "@chakra-ui/react";
import { Link } from "gatsby";
import * as React from "react";
import { FaApple, FaFacebook } from "react-icons/fa";
import request from "superagent";
import { LoadingView } from "../components/LoadingView";
import { PasswordInput } from "../components/PasswordInput";
import { loginFailedMessagesEnUs, LoginStatus } from "../model";
import {
  getApiEndpoint,
  redirectToMainApp,
  storeCredentialsIfLocalhost,
} from "../utils";
import { GoogleIcon } from "./ProviderIcons";

export const SignInForm = (props: StackProps) => {
  const isMobile = useBreakpointValue({ base: true, md: false });
  const [email, changeEmail] = React.useState("");
  const [password, changePassword] = React.useState("");
  const [signUpLoading, setSignUpLoading] = useBoolean(false);
  const [loginSuccess, setLoginSuccess] = useBoolean(false);
  const [loginErrorMessage, setLoginErrorMessage] = React.useState<
    LoginStatus | undefined
  >(undefined);
  const breakpointSize = useBreakpointValue({ base: "xs", md: "sm" });
  const borderColor = "blackAlpha.500";

  const signInEvent = () => {
    setLoginErrorMessage(undefined);
    signIn(
      email,
      password,
      () => {
        setSignUpLoading.off();
        setLoginSuccess.on();
      },
      (errorCode) => {
        setSignUpLoading.off();
        setLoginErrorMessage(errorCode);
      }
    );
    setSignUpLoading.on();
  };

  if (loginSuccess) {
    return <LoadingView />;
  }

  return (
    <Stack spacing="8" {...props}>
      <Heading size={"sm"}>{"Sign in"}</Heading>
      {loginErrorMessage && (
        <Alert status="warning" variant="left-accent">
          <AlertIcon />
          {loginFailedMessagesEnUs[loginErrorMessage]}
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
        <Button
          variant={"outline"}
          borderColor={borderColor}
          leftIcon={<GoogleIcon />}
          size="lg"
        >
          Sign in with Google
        </Button>
        <Button
          variant={"outline"}
          borderColor={borderColor}
          leftIcon={<FaFacebook fill="#1877F2" />}
          size="lg"
        >
          Sign in with Facebook
        </Button>
        <Button
          variant={"outline"}
          borderColor={borderColor}
          leftIcon={<FaApple />}
          size="lg"
        >
          Sign in with Apple
        </Button>
      </Stack>
    </Stack>
  );
};

async function signIn(
  email: string,
  password: string,
  onSuccess: () => void,
  onFail: (errorCode: LoginStatus) => void
) {
  try {
    const result = await request
      .post(getApiEndpoint("login"))
      .withCredentials()
      .send({
        username: email,
        password: password,
      });
    if (result.statusCode == 200) {
      onSuccess();
      storeCredentialsIfLocalhost(result);
      redirectToMainApp();
    }
  } catch (e: any) {
    if ("response" in e && "status" in e) {
      const error = e as request.ResponseError;
      const errorCode = error.response && error.response.body["error"];
      onFail(errorCode);
    } else {
      onFail("UNKNOWN");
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
