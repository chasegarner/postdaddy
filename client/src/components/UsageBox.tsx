import React from "react";
import { Box, Button, Center, Progress, Stack, Text } from "@chakra-ui/react";

export function UsageBox() {
  return (
    <Box bg="bg-accent-subtle" px="4" py="5" borderRadius="lg">
      <Stack spacing="4">
        <Stack spacing="1">
          <Text fontSize="sm" fontWeight="medium">
            Monthly Usage
          </Text>
          <Text fontSize="sm" color="on-accent-muted">
            Fill in some more information about you and your person.
          </Text>
        </Stack>
        <Progress
          value={80}
          size="sm"
          variant="on-accent"
          aria-label="Profile Update Progress"
        />
        <Center>
          <Button variant="ghost" size="sm" color="on-accent-muted">
            Upgrade Account
          </Button>
        </Center>
      </Stack>
    </Box>
  );
}
