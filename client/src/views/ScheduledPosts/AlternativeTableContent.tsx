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
      align="center"
      borderLeft={0}
      borderRight={0}
      borderTop={0}
      borderWidth="1px"
      direction="column"
      justify="center"
      minH="sm"
      py={4}
    >
      <Stack
        direction="column"
        justify="space-between"
        spacing={{ base: "5", md: "6" }}
      >
        <Stack align="center" spacing="1">
          <Text fontSize="xl" fontWeight="medium">
            {props.errorTitle}
          </Text>
          <Text color="muted" fontSize="sm">
            {props.errorMessage}
          </Text>
        </Stack>
        <Button
          as={Link}
          colorScheme="gray"
          iconSpacing="1"
          leftIcon={<RiAddFill fontSize="1.25em" />}
          size="xs"
          to={Paths.CreatePost}
          variant="outline"
        >
          {props.errorButtonText}
        </Button>
      </Stack>
    </Flex>
  );
}
