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
    <Stack spacing={6} justify="space-between" align={"center"} py={12}>
      <Stack align={"center"} spacing="1">
        <Heading
          fontSize={isDesktop ? "26" : undefined}
          size={isDesktop ? "sm" : "xs"}
          textAlign={"center"}
        >
          {props.title}
        </Heading>
        <Text fontSize={isDesktop ? "lg" : "md"} textAlign={"center"}>
          {props.message}
        </Text>
      </Stack>
      <HStack>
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
        {props.secondaryButtonText && (
          <Button
            size={isDesktop ? "sm" : "xs"}
            variant={"outline"}
            onClick={props.secondaryButtonAction}
          >
            {props.secondaryButtonText}
          </Button>
        )}
      </HStack>
    </Stack>
  );
}
