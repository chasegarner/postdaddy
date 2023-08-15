import { Button, Heading, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FaRedo } from "react-icons/fa";
import { FullScreenErrorLayout } from "../../layout/FullScreenErrorLayout";

export function ApplicationErrorView() {
  const [reloading, setReloading] = React.useState(false);

  return (
    <FullScreenErrorLayout>
      <Stack align="center">
        <Stack align="center" spacing={0}>
          <Heading fontWeight="bold" size={{ base: "lg", md: "xl" }}>
            Ouch.
          </Heading>
          <Text
            fontSize={{ base: "lg", md: "2xl" }}
            fontWeight="medium"
            textAlign="center"
          >
            (That&apos;s a bug.)
          </Text>
        </Stack>
        <Stack align="center" spacing={1}>
          <Text fontSize={{ base: "sm", md: "md" }}>
            Our team has been sent the details of the error.
          </Text>
          <Text fontSize={{ base: "sm", md: "md" }}>We&apos;re on it!</Text>
        </Stack>
      </Stack>
      <Button
        isLoading={reloading}
        leftIcon={<FaRedo />}
        loadingText="Reloading PostDaddy..."
        onClick={() => {
          setReloading(true);
          window.location.href = "/";
        }}
        size={{ base: "md", md: "lg" }}
      >
        Reload PostDaddy
      </Button>
    </FullScreenErrorLayout>
  );
}
