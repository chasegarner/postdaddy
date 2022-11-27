import {
  Button,
  Center,
  Flex,
  FormControl,
  FormLabel,
  Heading,
  HStack,
  Input,
  Stack,
  Text,
  useBreakpointValue,
  useToast,
} from "@chakra-ui/react";
import { navigate } from "gatsby";
import React from "react";
import request from "superagent";
import { getApiEndpoint, runRequest } from "../utils";

export function ResetPasswordView() {
  const [email, setEmail] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const toast = useToast();

  async function submit() {
    setLoading(true);
    const response = await sendPasswordResetEmail(email);
    if (response.status === 200) {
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
    <Flex direction={"row"} bgColor={"bg-surface"} minH={"100vh"}>
      <Center flex="1">
        <Stack spacing="8">
          <Stack spacing="6">
            <Stack spacing={{ base: "2", md: "3" }} textAlign="center">
              <Heading size={useBreakpointValue({ base: "xs", md: "sm" })}>
                {"Forgot Password?"}
              </Heading>
              <Text color="muted">
                {"We'll send you a link to reset your password."}
              </Text>
            </Stack>
          </Stack>
          <Stack spacing="6">
            <Stack spacing="5">
              <FormControl>
                <FormLabel htmlFor="email">{"Email Address"}</FormLabel>
                <Input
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
                />
              </FormControl>
            </Stack>
            <Stack spacing="4">
              <Button
                isDisabled={email.trim() === ""}
                loadingText="Sending email..."
                isLoading={loading}
                onClick={submit}
                variant="solid"
                colorScheme={"blue"}
              >
                Send Password Reset Email
              </Button>
            </Stack>
          </Stack>
        </Stack>
      </Center>
    </Flex>
  );
}

async function sendPasswordResetEmail(email: string) {
  const req = request
    .post(getApiEndpoint("reset-password"))
    .withCredentials()
    .send({
      username: email,
    });
  return await runRequest(req);
}
