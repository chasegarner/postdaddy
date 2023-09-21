import {
  Button,
  Heading,
  Stack,
  Text,
  useBreakpointValue,
} from "@chakra-ui/react";
import React from "react";
import { FaRedo } from "react-icons/fa";
import { FiLogOut } from "react-icons/fi";
import { GeneralApiErrorType } from "../../api/base";
import { logout } from "../../api/logout";
import { FullScreenErrorLayout } from "../../layout/FullScreenErrorLayout";

interface Props {
  problem: GeneralApiErrorType;
}

export function AuthorizationErrorView(props: Props) {
  return (
    <FullScreenErrorLayout>
      <Stack align="center" spacing={6}>
        <Stack align="center" spacing={0}>
          <Heading fontWeight="bold" size={{ base: "lg", md: "xl" }}>
            Ouch.
          </Heading>
          <Text
            fontSize={{ base: "lg", md: "2xl" }}
            fontWeight="medium"
            textAlign="center"
          >
            We&apos;re having trouble logging you in.
          </Text>
        </Stack>
        <Stack align="center" px="5" spacing={1}>
          <Text fontSize={{ base: "sm", md: "md" }} textAlign="center">
            Try reloading the app or logging out and back in again.
          </Text>
          <Text fontSize={{ base: "sm", md: "md" }} textAlign="center">
            If the problem persists, please try again later.
          </Text>
        </Stack>
      </Stack>
      <Stack
        direction={useBreakpointValue(
          { base: "column", md: "row" },
          { ssr: false },
        )}
        justify="center"
        px="6"
        width="100%"
      >
        <Button
          leftIcon={<FaRedo />}
          onClick={() => (window.location.href = "/")}
          size={{ base: "md", md: "lg" }}
        >
          Reload PostDaddy
        </Button>
        <Button
          leftIcon={<FiLogOut />}
          onClick={() => logout()}
          size={{ base: "md", md: "lg" }}
        >
          Logout
        </Button>
      </Stack>
    </FullScreenErrorLayout>
  );
}
