import React from "react";
import { Box, Button, Center, Progress, Stack, Text } from "@chakra-ui/react";

export function UsageBox() {
  return (
    <Box bg="bg-accent-subtle" borderRadius="lg" px="4" py="5">
      <Stack spacing="4">
        <Stack spacing="1">
          <Text fontSize="sm" fontWeight="medium">
            Monthly Usage
          </Text>
          <Text color="on-accent-muted" fontSize="sm">
            Fill in some more information about you and your person.
          </Text>
        </Stack>
        <Progress
          aria-label="Profile Update Progress"
          size="sm"
          value={80}
          variant="on-accent"
        />
        <Center>
          <Button color="on-accent-muted" size="sm" variant="ghost">
            Upgrade Account
          </Button>
        </Center>
      </Stack>
    </Box>
  );
}
