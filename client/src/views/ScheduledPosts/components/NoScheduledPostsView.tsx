import { Button, Flex, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { RiAddFill } from "react-icons/ri";
import { Link } from "react-router-dom";
import { Paths } from "../../../routes";

interface Props {
  title: string;
  message: string;
  buttonText: string;
}

export function NoScheduledPostsView(props: Props) {
  return (
    <Flex
      direction="column"
      justify={"center"}
      align="center"
      py={4}
      minH={"xs"}
    >
      <Stack
        direction="column"
        spacing={{ base: "5", md: "6" }}
        justify="space-between"
      >
        <Stack align={"center"} spacing="1">
          <Text fontSize="xl" fontWeight="medium">
            {props.title}
          </Text>
          <Text fontSize="sm" color="muted">
            {props.message}
          </Text>
        </Stack>
        <Button
          as={Link}
          to={Paths.CreatePost}
          colorScheme={"gray"}
          iconSpacing="1"
          size={"sm"}
          variant={"outline"}
          leftIcon={<RiAddFill fontSize="1.25em" />}
        >
          {props.buttonText}
        </Button>
      </Stack>
    </Flex>
  );
}
