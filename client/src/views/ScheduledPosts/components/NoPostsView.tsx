import { Button, Flex, HStack, Heading, Stack, Text } from "@chakra-ui/react";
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
  secondaryButtonText?: string;
  secondaryButtonAction?: () => void;
}

export function NoPostsView(props: Props) {
  const isDesktop = useIsDesktop();
  return (
    <Stack align="center" justify="space-between" py={12} spacing={6}>
      <Stack align="center" spacing="1">
        <Heading
          fontSize={isDesktop ? "26" : undefined}
          size={isDesktop ? "sm" : "xs"}
          textAlign="center"
        >
          {props.title}
        </Heading>
        <Text fontSize={isDesktop ? "lg" : "md"} textAlign="center">
          {props.message}
        </Text>
      </Stack>
      <HStack>
        <Button
          as={Link}
          colorScheme="gray"
          leftIcon={<BsPencilSquare />}
          size="sm"
          to={Paths.CreatePost}
          variant="outline"
        >
          {props.buttonText}
        </Button>
        {props.secondaryButtonText && (
          <Button
            onClick={props.secondaryButtonAction}
            size="sm"
            variant="outline"
          >
            {props.secondaryButtonText}
          </Button>
        )}
      </HStack>
    </Stack>
  );
}
