import { Button, Heading, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FiArrowLeft } from "react-icons/fi";
import { Link } from "react-router-dom";
import { Paths } from "../routes";
import { setPageTitle } from "../utilities/title";

export function NotFoundView() {
  React.useEffect(() => {
    setPageTitle("Page Not Found");
  }, []);

  return (
    <Stack alignItems="center" height="85vh" justify="center" padding={10}>
      <Heading size="lg">404&apos;d.</Heading>
      <Text fontSize="xl" pb={4} textAlign="center">
        The page you&apos;ve requested does not exist.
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
        Return to Posts
      </Button>
    </Stack>
  );
}
