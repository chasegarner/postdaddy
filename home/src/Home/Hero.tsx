import { Box, Button, Heading, LightMode, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { DemoVideo } from "./DemoVideo";

export function Hero() {
  return (
    <Box as="section" bg="gray.800" color="white" py="7.5rem">
      <Box
        maxW={{ base: "xl", md: "5xl" }}
        mx="auto"
        px={{ base: "6", md: "8" }}
      >
        <Box textAlign="center">
          <Heading
            as="h1"
            size="lg"
            fontWeight="extrabold"
            maxW="48rem"
            mx="auto"
            lineHeight="1.2"
            letterSpacing="tight"
          >
            Your personal assistant for Reddit.
          </Heading>
          <Text fontSize="xl" mt="4" maxW="xl" mx="auto">
            Automate and optimize your Reddit experience to gain followers
            effortlessly.
          </Text>
        </Box>

        <Stack
          justify="center"
          direction={{ base: "column", md: "row" }}
          mt="10"
          mb="10"
          spacing="4"
        >
          <LightMode>
            <Button
              as="a"
              href="#"
              size="lg"
              colorScheme="blue"
              px="8"
              fontWeight="bold"
              fontSize="md"
            >
              Get started free
            </Button>
          </LightMode>
        </Stack>
        {/* <DemoVideo></DemoVideo> */}
      </Box>
    </Box>
  );
}
