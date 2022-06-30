import { Button, Heading, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FiArrowLeft } from "react-icons/fi";
import { Link } from "react-router-dom";
import { Paths } from "../routes";

export function NotPermittedView() {
  // TODO: This page is ugly.
  return (
    <Stack
      padding={10}
      alignItems={"center"}
      justify={"center"}
      height={"75vh"}
    >
      <Heading size={"lg"}>Unauthorized</Heading>
      <Text fontSize={"xl"} pb={4}>
        You are not permitted to view this page. Contact your team administrator
        if you think you need access.
      </Text>
      <Button
        as={Link}
        to={Paths.ScheduledPosts}
        colorScheme={"gray"}
        iconSpacing="1"
        size={"md"}
        variant={"outline"}
        leftIcon={<FiArrowLeft />}
      >
        {"Return home"}
      </Button>
    </Stack>
  );
}
