import {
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
import * as React from "react";
import { Link, useNavigate } from "react-router-dom";
import request from "superagent";
import { redirectToMainApp, storeCredentialsIfLocalhost } from "../utils";
import { LogoIcon } from "./Logo";

export const SignInForm = (props: StackProps) => {
  const isMobile = useBreakpointValue({ base: true, md: false });
  const [email, changeEmail] = React.useState("");
  const [password, changePassword] = React.useState("");
  const [signUpLoading, setSignUpLoading] = useBoolean(false);

  const signInEvent = () => {
    signIn(
      email,
      password,
      () => setSignUpLoading.off(),
      () => setSignUpLoading.off()
    );
    setSignUpLoading.on();
  };

  const navigate = useNavigate();

  return (
    <Stack spacing="8" {...props}>
      <Stack spacing="6">
        {isMobile && <LogoIcon />}
        <Stack spacing={{ base: "2", md: "3" }} textAlign="center">
          <Heading size={useBreakpointValue({ base: "xs", md: "sm" })}>
            {"Sign in to your account"}
          </Heading>
          <HStack spacing="1" justify="center">
            <Text color="muted">{"Don't have an account?"}</Text>
            <Button as={Link} to="/sign-up" variant="link" colorScheme="blue">
              {"Sign up"}
            </Button>
          </HStack>
        </Stack>
      </Stack>
      <Stack spacing="6">
        <Stack spacing="5">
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
                  signInEvent();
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
                  signInEvent();
                }
              }}
            />
          </FormControl>
        </Stack>
        <HStack justify="space-between">
          {/* <Checkbox isDisabled={signUpLoading} defaultIsChecked>
            {"Remember me"}
          </Checkbox> */}
          <Button
            variant="link"
            colorScheme="blue"
            size="sm"
            onClick={() => navigate("/reset-password")}
          >
            {"Forgot password"}
          </Button>
        </HStack>
        <Stack spacing="4">
          <Button
            loadingText="Signing in..."
            isLoading={signUpLoading}
            onClick={() => signInEvent()}
            variant="solid"
            colorScheme={"blue"}
          >
            Sign in
          </Button>
        </Stack>
      </Stack>
    </Stack>
  );
};

async function signIn(
  email: string,
  password: string,
  onSuccess: () => void,
  onFail: () => void
) {
  try {
    const result = await request
      .post(`https://auth.${SERVICE_URL}/v1/login`)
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
  } catch (e) {
    onFail();
    alert(e);
  }
}
