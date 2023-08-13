import { Button, Heading, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FiArrowLeft } from "react-icons/fi";
import { Link } from "react-router-dom";
import { Paths } from "../routes";

export function NotPermittedView() {
  return (
    <Stack alignItems="center" height="75vh" justify="center" padding={10}>
      <Heading size="lg">Unauthorized</Heading>
      <Text fontSize="xl" pb={4}>
        You are not permitted to view this page. Contact your team administrator
        if you think you need access.
      </Text>
      <Button
        as={Link}
        colorScheme="gray"
        iconSpacing="1"
        leftIcon={<FiArrowLeft />}
        size="md"
        to={Paths.ScheduledPosts}
        variant="outline"
      >
        Return home
      </Button>
    </Stack>
  );
}
