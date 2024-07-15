import { Center, Spinner, Stack, Text, useToast } from "@chakra-ui/react";
import React from "react";
import { ManagableDialogProps } from "../../../../components/ActionDialog";
import DialogBox from "../../../../components/DialogBox";
import {
  NotificationType,
  showNotification,
  showErrorNotification,
} from "../../../../context/NotificationContext";
import { TikTokAccount } from "../../../../model/app-context";
import { useReloadApplicationState } from "../../../../context/ApplicationStateContext";
import { previewDeleteRedditAccount } from "../../../../api/reddit";
import { deleteTikTokAccount } from "../../../../api/tiktok";

interface OwnProps {
  account: TikTokAccount;
}

type Props = ManagableDialogProps & OwnProps;

export function DeleteTikTokAccountModal(props: Props) {
  const { account, onClose, isOpen, onCloseComplete } = props;
  const toast = useToast();
  const reloadApplicationState = useReloadApplicationState();

  const [deleteLoading, setDeleteLoading] = React.useState(false);
  const [scheduledPostCount, setScheduledPostCount] = React.useState<
    number | "error" | undefined
  >();

  async function getScheduledPostCount() {
    const [success, response] = await previewDeleteRedditAccount(account.name);

    if (success) {
      setScheduledPostCount(response.scheduled);
    } else {
      setScheduledPostCount("error");
    }
  }

  React.useEffect(() => {
    getScheduledPostCount();
  }, []);

  return (
    <DialogBox
      awaiting={deleteLoading}
      isOpen={isOpen}
      modalProps={{
        size: "2xl",
      }}
      okButtonAction={async () => {
        setDeleteLoading(true);
        const [success, response] = await deleteTikTokAccount(account.id);
        setDeleteLoading(false);
        if (success) {
          await reloadApplicationState();
          showNotification(
            {
              title: "TikTok Account Unlinked",
              description: `Removed TikTok account "${account.name}" successfully.`,
              type: NotificationType.Success,
              hasClose: true,
            },
            toast,
          );
          onClose();
        } else {
          showErrorNotification(
            toast,
            "Failed to unlink TikTok account",
            response,
          );
        }
      }}
      okButtonProps={{
        colorScheme: "red",
        isDisabled: scheduledPostCount === undefined,
      }}
      okButtonTitle={`Disconnect "${account.name}"`}
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      title="Disconnect TikTok account?"
    >
      {scheduledPostCount === undefined && (
        <Center>
          <Spinner size="md" />
        </Center>
      )}
      {scheduledPostCount !== undefined && (
        <Stack spacing={3}>
          <Text>
            The connection to TikTok account{" "}
            <Text as="span" fontWeight="semibold">
              {account.name}
            </Text>{" "}
            will be deleted.
          </Text>
          {scheduledPostCount === "error" && (
            <Text>
              All posts currently scheduled for this account will fail to post
              unless the account is reconnected or the posts are manually
              reassigned to a new account before the scheduled post date.
            </Text>
          )}
          {typeof scheduledPostCount === "number" && scheduledPostCount > 0 && (
            <Text>
              The{" "}
              <Text as="span" fontWeight="semibold">
                {scheduledPostCount}{" "}
                {scheduledPostCount === 1 ? "post" : "posts"}
              </Text>{" "}
              scheduled for this account will fail to post unless the account is
              reconnected or the posts are manually reassigned to a new account
              before the scheduled post date.
            </Text>
          )}
          <Text>This account may be reconnected later.</Text>
        </Stack>
      )}
    </DialogBox>
  );
}
