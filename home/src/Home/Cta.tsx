import {
  Box,
  Button,
  Container,
  Heading,
  ListItem,
  Stack,
  Text,
  UnorderedList,
  useBreakpointValue,
} from "@chakra-ui/react";
import React from "react";
import { Link } from "react-router-dom";

export function Cta() {
  return (
    <Box as="section" bg="bg-surface">
      <Container py={{ base: "16", md: "24" }}>
        <Stack spacing={{ base: "8", md: "10" }}>
          <Stack spacing={{ base: "4", md: "5" }} align="center">
            <Heading size={useBreakpointValue({ base: "sm", md: "md" })}>
              Ready for more views?
            </Heading>
            <Text color="muted" maxW="2xl" textAlign="center" fontSize="xl">
              Try Agent risk-free to start automating your business and start
              gaining more karma, views, and followers.
            </Text>
            <UnorderedList>
              <ListItem>Schedule up to 5 posts per month for free</ListItem>
              <ListItem>Try advanced features</ListItem>
              <ListItem>No credit card required</ListItem>
            </UnorderedList>
          </Stack>
          <Stack
            spacing="3"
            direction={{ base: "column", sm: "row" }}
            justify="center"
          >
            <Button variant="primary" size="lg" as={Link} to="/sign-up">
              {/* TODO: Make an XL button variant for here. */}
              Try for Free
            </Button>
          </Stack>
        </Stack>
      </Container>
    </Box>
  );
}
