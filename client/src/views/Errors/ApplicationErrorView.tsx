import { Button, Heading, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FaRedo } from "react-icons/fa";
import { FullScreenErrorLayout } from "../../layout/FullScreenErrorLayout";

export function ApplicationErrorView() {
  const [reloading, setReloading] = React.useState(false);

  return (
    <FullScreenErrorLayout>
      <Stack align={"center"}>
        <Stack align={"center"} spacing={0}>
          <Heading size={{ base: "lg", md: "xl" }} fontWeight={"bold"}>
            Ouch.
          </Heading>
          <Text
            fontSize={{ base: "lg", md: "2xl" }}
            fontWeight="medium"
            textAlign={"center"}
          >
            (That's a bug.)
          </Text>
        </Stack>
        <Stack align={"center"} spacing={1}>
          <Text fontSize={{ base: "sm", md: "md" }}>
            Our team has been sent the details of the error.
          </Text>
          <Text fontSize={{ base: "sm", md: "md" }}>We're on it!</Text>
        </Stack>
      </Stack>
      <Button
        leftIcon={<FaRedo />}
        size={{ base: "md", md: "lg" }}
        onClick={() => {
          setReloading(true);
          window.location.href = "/";
        }}
        isLoading={reloading}
        loadingText={"Reloading PostDaddy..."}
      >
        Reload PostDaddy
      </Button>
    </FullScreenErrorLayout>
  );
}
