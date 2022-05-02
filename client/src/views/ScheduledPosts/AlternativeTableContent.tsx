import { Button, Flex, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { RiAddFill } from "react-icons/ri";
import { Link } from "react-router-dom";
import { Paths } from "../../routes";

interface Props {
  errorTitle: string;
  errorMessage: string;
  errorButtonText: string;
}

export function AlternativeTableContent(props: Props) {
  return (
    <Flex
      direction="column"
      justify={"center"}
      align="center"
      borderWidth="1px"
      borderTop={0}
      borderLeft={0}
      borderRight={0}
      py={4}
      minH={"sm"}
    >
      <Stack
        direction="column"
        spacing={{ base: "5", md: "6" }}
        justify="space-between"
      >
        <Stack align={"center"} spacing="1">
          <Text fontSize="xl" fontWeight="medium">
            {props.errorTitle}
          </Text>
          <Text fontSize="sm" color="muted">
            {props.errorMessage}
          </Text>
        </Stack>
        <Button
          as={Link}
          to={Paths.CreatePost}
          colorScheme={"gray"}
          iconSpacing="1"
          size={"xs"}
          variant={"outline"}
          leftIcon={<RiAddFill fontSize="1.25em" />}
        >
          {props.errorButtonText}
        </Button>
      </Stack>
    </Flex>
  );
}
