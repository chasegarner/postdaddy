import {
  Button,
  FormControl,
  FormLabel,
  Heading,
  Input,
  Stack,
  Text,
  useBreakpointValue,
  useToast,
} from "@chakra-ui/react";
import axios from "axios";
import { Link, navigate } from "gatsby";
import React from "react";
import { getApiEndpoint, runRequest } from "../utils";
import { SignInLayout } from "./SignInLayout";

export function ResetPasswordView() {
  const [email, setEmail] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const toast = useToast();

  async function submit() {
    setLoading(true);
    const response = await sendPasswordResetEmail(email);
    if (response && response.status === 200) {
      toast({
        title: "Reset email sent",
        description: `Sent password reset email to ${email}!`,
        status: "success",
        duration: 10000,
        isClosable: true,
        position: "top-right",
      });
      navigate("/login");
    } else {
      toast({
        title: "Reset email not sent",
        description: `An error occurred sending the email.`,
        status: "error",
        duration: 10000,
        isClosable: true,
        position: "top-right",
      });
    }
    setLoading(false);
  }

  return (
    <SignInLayout hidePanel={true}>
      <Stack spacing="8">
        <Stack spacing="3">
          <Heading
            size={useBreakpointValue(
              { base: "xs", md: "sm" },
              { fallback: "md" }
            )}
          >
            {"Reset Password"}
          </Heading>
          <Text color="muted">
            {"Forgot your password? We'll send you a link to reset it."}
          </Text>
        </Stack>
        <Stack spacing="5">
          <FormControl>
            <FormLabel htmlFor="email">{"Email Address"}</FormLabel>
            <Input
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck="false"
              id="email"
              value={email}
              onChange={(f) => setEmail(f.target.value)}
              placeholder="Enter your email"
              type="email"
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  submit();
                }
              }}
              size="lg"
            />
          </FormControl>
          <Stack align={"start"} spacing="4">
            <Button
              isDisabled={email.trim() === ""}
              loadingText="Sending email..."
              isLoading={loading}
              onClick={submit}
              variant="solid"
              colorScheme={"blue"}
              size="lg"
              width={"100%"}
            >
              Send Password Reset Email
            </Button>
            <Button
              as={Link}
              to="/login"
              variant="link"
              colorScheme="blue"
              size="sm"
            >
              Return to sign in
            </Button>
          </Stack>
        </Stack>
      </Stack>
    </SignInLayout>
  );
}

async function sendPasswordResetEmail(email: string) {
  const req = axios.post(
    getApiEndpoint("reset-password"),
    {
      username: email,
    },
    {
      withCredentials: true,
    }
  );
  return await runRequest(req);
}
