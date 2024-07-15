import { Center, Spinner, Stack, Text, useToast } from "@chakra-ui/react";
import React from "react";
import { ManagableDialogProps } from "../../../../components/ActionDialog";
import DialogBox from "../../../../components/DialogBox";
import {
  NotificationType,
  showNotification,
  showErrorNotification,
} from "../../../../context/NotificationContext";
import { RedditAccount } from "../../../../model/app-context";
import { useReloadApplicationState } from "../../../../context/ApplicationStateContext";
import {
  previewDeleteRedditAccount,
  removeRedditAccount,
} from "../../../../api/reddit";

interface OwnProps {
  account: RedditAccount;
}

type Props = ManagableDialogProps & OwnProps;

export function DeleteRedditAccountModal(props: Props) {
  const { account, onClose, isOpen, onCloseComplete } = props;
  const toast = useToast();
  const reloadApplicationState = useReloadApplicationState();

  const [deleteLoading, setDeleteLoading] = React.useState(false);
  const [scheduledPostCount, setScheduledPostCount] = React.useState<
    number | "error" | undefined
  >();

  async function getScheduledPostCount() {
    const [success, response] = await previewDeleteRedditAccount(
      account.username,
    );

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
        const [success, response] = await removeRedditAccount(account.username);
        setDeleteLoading(false);
        if (success) {
          await reloadApplicationState();
          showNotification(
            {
              title: "Reddit Account Unlinked",
              description: `Removed Reddit account "${account.username}" successfully.`,
              type: NotificationType.Success,
              hasClose: true,
            },
            toast,
          );
          onClose();
        } else {
          showErrorNotification(
            toast,
            "Failed to unlink Reddit account",
            response,
          );
        }
      }}
      okButtonProps={{
        colorScheme: "red",
        isDisabled: scheduledPostCount === undefined,
      }}
      okButtonTitle={`Disconnect "${account.username}"`}
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      title="Disconnect Reddit account?"
    >
      {scheduledPostCount === undefined && (
        <Center>
          <Spinner size="md" />
        </Center>
      )}
      {scheduledPostCount !== undefined && (
        <Stack spacing={3}>
          <Text>
            The connection to Reddit account{" "}
            <Text as="span" fontWeight="semibold">
              {account.username}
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
