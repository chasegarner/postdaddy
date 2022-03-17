import { Box, Stack, useColorModeValue } from "@chakra-ui/react";
import * as React from "react";
import { AccountSettings } from "./AccountSettings";
import { DangerZoneSettings } from "./DangerZoneSettings";
import { RedditAccountSettings } from "./RedditAccountSettings";

const UserSettings = () => (
  <Box
    bg={useColorModeValue("gray.50", "gray.800")}
    px={{ base: "4", md: "10" }}
    py="16"
  >
    <Stack spacing="12">
      <AccountSettings />
      <RedditAccountSettings />
      <DangerZoneSettings />
    </Stack>
  </Box>
);

export default UserSettings;
