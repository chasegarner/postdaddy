import { Button, Flex, Heading, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { RiAddFill } from "react-icons/ri";
import { Link } from "react-router-dom";
import { Paths } from "../../../routes";
import { useIsDesktop } from "../../../hooks/desktop";
import { BsPencilSquare } from "react-icons/bs";

interface Props {
  title: string;
  message: string;
  buttonText: string;
}

export function NoPostsView(props: Props) {
  const isDesktop = useIsDesktop();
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
          <Heading size={isDesktop ? "sm" : "xs"} textAlign={"center"}>
            {props.title}
          </Heading>
          <Text fontSize={isDesktop ? "lg" : "md"} textAlign={"center"}>
            {props.message}
          </Text>
        </Stack>
        <Stack>
          <Button
            as={Link}
            to={Paths.CreatePost}
            size={isDesktop ? "sm" : "xs"}
            colorScheme={"gray"}
            variant={"outline"}
            leftIcon={<BsPencilSquare />}
          >
            {props.buttonText}
          </Button>
        </Stack>
      </Stack>
    </Flex>
  );
}
