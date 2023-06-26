import { Button, Heading, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FiArrowLeft } from "react-icons/fi";
import { Link } from "react-router-dom";
import { Paths } from "../routes";
import { setPageTitle } from "../utils";

export function NotFoundView() {
  React.useEffect(() => {
    setPageTitle("Page Not Found");
  }, []);

  return (
    <Stack
      padding={10}
      alignItems={"center"}
      justify={"center"}
      height={"85vh"}
    >
      <Heading size={"lg"}>404'd.</Heading>
      <Text textAlign={"center"} fontSize={"xl"} pb={4}>
        The page you've requested does not exist.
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
        {"Return to Posts"}
      </Button>
    </Stack>
  );
}
