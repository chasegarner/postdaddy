import { Stack, Text, useToast } from "@chakra-ui/react";
import React from "react";
import { ManagableDialogProps } from "../../../../components/ActionDialog";
import DialogBox from "../../../../components/DialogBox";
import {
  NotificationType,
  showNotification,
  showErrorNotification,
} from "../../../../context/NotificationContext";
import { RedgifsAccount } from "../../../../model/app-context";
import { useReloadApplicationState } from "../../../../context/ApplicationStateContext";
import {
  RedgifsAccountSettings,
  deleteRedgifsAccount,
  getRedgifsAccountSettings,
} from "../../../../api/redgifs";
import { makeGrammaticalList } from "../../../../utilities/string";

interface OwnProps {
  account: RedgifsAccount;
}

type Props = ManagableDialogProps & OwnProps;

export function DeleteRedgifsAccountModal(props: Props) {
  const { account, isOpen, onClose, onCloseComplete } = props;
  const toast = useToast();
  const reloadApplicationState = useReloadApplicationState();

  const [deleteLoading, setDeleteLoading] = React.useState(false);

  const [accountSettings, setAccountSettings] = React.useState<
    RedgifsAccountSettings | "error" | undefined
  >();

  const loadAccountSettings = async () => {
    const [success, response] = await getRedgifsAccountSettings(
      account.username,
    );

    if (success) {
      setAccountSettings(response.settings);
    } else {
      setAccountSettings("error");
    }
  };

  React.useEffect(() => {
    loadAccountSettings();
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
        const [success, response] = await deleteRedgifsAccount(
          account.username,
        );
        setDeleteLoading(false);
        if (success) {
          await reloadApplicationState();
          showNotification(
            {
              title: "RedGIFs Account Unlinked",
              description: `Removed RedGIFs account "${account.username}" successfully.`,
              type: NotificationType.Success,
              hasClose: true,
            },
            toast,
          );
          onClose();
        } else {
          showErrorNotification(
            toast,
            "Failed to unlink RedGIFs account",
            response,
          );
        }
      }}
      okButtonProps={{
        colorScheme: "red",
        isDisabled: accountSettings === undefined,
      }}
      okButtonTitle={`Disconnect "${account.username}"`}
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      title="Disconnect RedGIFs account?"
    >
      <Stack spacing={3}>
        <Text>
          The connection to RedGIFs account{" "}
          <Text as="span" fontWeight="semibold">
            {account.username}
          </Text>{" "}
          will be deleted.
        </Text>
        {accountSettings !== undefined &&
          accountSettings !== "error" &&
          accountSettings.linked_reddit_accounts.length > 0 && (
            <>
              <Text>
                This account is currently connected to the following Reddit
                account
                {accountSettings.linked_reddit_accounts.length === 1 ? "" : "s"}
                :{" "}
                <Text as="span" fontWeight="semibold">
                  {makeGrammaticalList(
                    accountSettings.linked_reddit_accounts,
                    "and",
                    false,
                  )}
                </Text>
                .
              </Text>
              <Text>
                If this account is disconnected, any currently scheduled adult
                NSFW posts for these Reddit accounts will fail unless they are
                linked to another RedGIFs account before their scheduled post
                times.
              </Text>
            </>
          )}
        {accountSettings === "error" && (
          <Text>
            If this account is disconnected, any currently scheduled adult NSFW
            posts for Reddit accounts using this connection will fail unless
            they are linked to another RedGIFs account before their scheduled
            post times.
          </Text>
        )}
        <Text>This account may be reconnected later.</Text>
      </Stack>
    </DialogBox>
  );
}
