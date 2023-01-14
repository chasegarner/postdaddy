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
import { ApiErrorType } from "../../api/base";
import { logout } from "../../api/logout";
import { FullScreenErrorLayout } from "../../layout/FullScreenErrorLayout";

interface Props {
  problem: ApiErrorType;
}

export function AuthorizationErrorView(props: Props) {
  return (
    <FullScreenErrorLayout>
      <Stack align={"center"} spacing={6}>
        <Stack align={"center"} spacing={0}>
          <Heading fontWeight={"bold"}>Ouch.</Heading>
          <Text fontSize={"2xl"} fontWeight="medium">
            We're having trouble logging you in.
          </Text>
        </Stack>
        <Stack align={"center"} spacing={1}>
          <Text fontSize={"md"}>
            Try reloading the app or logging out and back in again.
          </Text>
          <Text>If the problem persists, please try again later.</Text>
        </Stack>
      </Stack>
      <Stack
        direction={useBreakpointValue(
          { base: "column", md: "row" },
          { ssr: false }
        )}
      >
        <Button
          leftIcon={<FaRedo />}
          size={"lg"}
          onClick={() => (window.location.href = "/")}
        >
          Reload PostDaddy
        </Button>
        <Button leftIcon={<FiLogOut />} size={"lg"} onClick={() => logout()}>
          Logout
        </Button>
      </Stack>
    </FullScreenErrorLayout>
  );
}
