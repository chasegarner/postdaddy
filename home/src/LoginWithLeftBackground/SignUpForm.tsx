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
import { Link } from "react-router-dom";
import request from "superagent";
import { redirectToMainApp, storeCredentialsIfLocalhost } from "../utils";
import { LogoIcon } from "./Logo";

export const SignUpForm = (props: StackProps) => {
  const isMobile = useBreakpointValue({ base: true, md: false });
  const [name, changeName] = React.useState("");
  const [email, changeEmail] = React.useState("");
  const [password, changePassword] = React.useState("");
  const [signUpLoading, setSignUpLoading] = useBoolean(false);

  const signUpEvent = () => {
    createUser(
      email,
      password,
      () => setSignUpLoading.off(),
      () => setSignUpLoading.off()
    );
    setSignUpLoading.on();
  };

  return (
    <Stack spacing="8" {...props}>
      <Stack spacing="6">
        {isMobile && <LogoIcon />}
        <Stack spacing={{ base: "2", md: "3" }} textAlign="center">
          <Heading size={useBreakpointValue({ base: "xs", md: "sm" })}>
            {"Sign up for an account"}
          </Heading>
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
          <Checkbox isDisabled={signUpLoading} defaultIsChecked>
            {"Remember me"}
          </Checkbox>
          {/* <Button variant="link" colorScheme="blue" size="sm">
            {"Forgot password"}
          </Button> */}
        </HStack>
        <Stack spacing="4">
          <Button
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
  onFail: () => void
) {
  try {
    const result = await request
      .post(`https://auth.${SERVICE_URL}/v1/sign-up`)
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
