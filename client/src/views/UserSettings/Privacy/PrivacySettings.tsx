import { Stack, StackProps } from "@chakra-ui/react";
import React from "react";
import { DangerZoneSettings } from "./DangerZoneSettings";

export function PrivacySettings(props: StackProps) {
  return (
    <Stack spacing="10">
      <DangerZoneSettings />
    </Stack>
  );
}
