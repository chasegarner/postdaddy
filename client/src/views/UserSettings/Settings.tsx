import { Box, Stack, useColorModeValue } from "@chakra-ui/react";
import * as React from "react";
import { PersonalDetails } from "./PersonalDetails";
import { DangerZoneSettings } from "./DangerZoneSettings";
import { RedditAccountSettings } from "./RedditAccountSettings";
import { AccountPreferences } from "./AccountPreferences";

const UserSettings = () => (
  <Box
    bg={useColorModeValue("gray.50", "gray.800")}
    px={{ base: "4", md: "10" }}
    py="16"
  >
    <Stack spacing="12">
      <PersonalDetails />
      <AccountPreferences />
      <RedditAccountSettings />
      <DangerZoneSettings />
    </Stack>
  </Box>
);

export default UserSettings;
