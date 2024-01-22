import { Button, FormControl, Input, Stack, useToast } from "@chakra-ui/react";
import React from "react";
import { HeadingGroup } from "../../UserSettings/HeadingGroup";
import { Card } from "../../../components/Card";
import { useIsDesktop } from "../../../hooks/desktop";
import { adminBanUser, adminUnbanUser } from "../../../api/admin";
import {
  NotificationType,
  showNotification,
  showErrorNotification,
} from "../../../context/NotificationContext";

export function BanControl() {
  const isDesktop = useIsDesktop();
  const toast = useToast();

  const [identifier, setIdentifier] = React.useState("");
  const [banLoading, setBanLoading] = React.useState(false);
  const [unbanLoading, setUnbanLoading] = React.useState(false);

  const buttonsDisabled = banLoading || identifier.trim() === "";

  async function banOrUnbanUser(ban: boolean) {
    ban ? setBanLoading(true) : setUnbanLoading(true);
    const [success, response] = ban
      ? await adminBanUser(identifier)
      : await adminUnbanUser(identifier);
    if (success) {
      showNotification(
        {
          title: `Account successfully ${ban ? "banned" : "unbanned"}.`,
          description: `Status for account ${response.result.user} was successfully updated.`,
          type: NotificationType.Success,
          hasClose: true,
        },
        toast,
      );
    } else {
      showErrorNotification(toast, "Failed to change account status", response);
    }
    setBanLoading(false);
    setUnbanLoading(false);
  }

  return (
    <Stack as="section" spacing="6">
      <HeadingGroup
        description="Ban or unban user with email address or entity ID."
        size="xs"
        title="Ban/Unban User"
      />
      <Card>
        <Stack spacing={4}>
          <Stack spacing={4} direction={isDesktop ? "row" : "column"}>
            <FormControl>
              <Input
                isReadOnly={banLoading}
                name="identifier"
                onChange={(e) => {
                  setIdentifier(e.target.value);
                }}
                placeholder="known email or entity_id"
                value={identifier}
              />
            </FormControl>
          </Stack>
          <Stack direction={isDesktop ? "row" : "column"}>
            <Button
              colorScheme="blue"
              isDisabled={buttonsDisabled || unbanLoading}
              isLoading={banLoading}
              loadingText="Banning..."
              onClick={() => banOrUnbanUser(true)}
            >
              Ban User
            </Button>
            <Button
              colorScheme="blue"
              isDisabled={buttonsDisabled || banLoading}
              isLoading={unbanLoading}
              loadingText="Unbanning..."
              onClick={() => banOrUnbanUser(false)}
            >
              Unban User
            </Button>
          </Stack>
        </Stack>
      </Card>
    </Stack>
  );
}
