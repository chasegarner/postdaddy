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
          <Heading size={{ base: "lg", md: "xl" }} fontWeight={"bold"}>
            Ouch.
          </Heading>
          <Text
            fontSize={{ base: "lg", md: "2xl" }}
            fontWeight="medium"
            textAlign={"center"}
          >
            We're having trouble logging you in.
          </Text>
        </Stack>
        <Stack align={"center"} spacing={1} px="5">
          <Text fontSize={{ base: "sm", md: "md" }} textAlign={"center"}>
            Try reloading the app or logging out and back in again.
          </Text>
          <Text fontSize={{ base: "sm", md: "md" }} textAlign={"center"}>
            If the problem persists, please try again later.
          </Text>
        </Stack>
      </Stack>
      <Stack
        px="6"
        width={"100%"}
        justify={"center"}
        direction={useBreakpointValue(
          { base: "column", md: "row" },
          { ssr: false },
        )}
      >
        <Button
          leftIcon={<FaRedo />}
          size={{ base: "md", md: "lg" }}
          onClick={() => (window.location.href = "/")}
        >
          Reload PostDaddy
        </Button>
        <Button
          leftIcon={<FiLogOut />}
          size={{ base: "md", md: "lg" }}
          onClick={() => logout()}
        >
          Logout
        </Button>
      </Stack>
    </FullScreenErrorLayout>
  );
}
