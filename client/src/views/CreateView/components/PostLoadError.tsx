import { Button, Center, Heading, Icon, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FiAlertTriangle, FiArrowLeft } from "react-icons/fi";
import { Link } from "react-router-dom";
import { Paths } from "../../../routes";

type Props = {
  title: string;
  message: string;
};

export function PostLoadError(props: Props) {
  const { title, message } = props;
  return (
    <Center height={{ base: "50vh", lg: "90vh" }}>
      <Stack alignItems="center" padding={10}>
        <Icon as={FiAlertTriangle} boxSize="16" color="gray.600" />
        <Heading size="md">{title}</Heading>
        <Text pb={2} textAlign="center">
          {message}
        </Text>
        <Button
          as={Link}
          colorScheme="gray"
          iconSpacing="1"
          leftIcon={<FiArrowLeft fontSize="1.25em" />}
          size="sm"
          to={Paths.ScheduledPosts}
          variant="outline"
        >
          Return to Posts
        </Button>
      </Stack>
    </Center>
  );
}
