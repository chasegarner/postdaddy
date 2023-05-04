import { Stack, Text, useToast } from "@chakra-ui/react";
import React from "react";
import { ManagableDialogProps } from "../../components/ActionDialog";
import DialogBox from "../../components/DialogBox";
import {
  NotificationType,
  generateNotification,
  showApiError,
} from "../../context/NotificationContext";
import { RedgifsAccount } from "../../model/app-context";
import {
  reloadUserInfo,
  useContextDispatch,
} from "../../context/UserInfoContext";
import { deleteRedgifsAccount } from "../../api/redgifs";

interface OwnProps {
  account: RedgifsAccount;
}

type Props = ManagableDialogProps & OwnProps;

export function DeleteRedgifsAccountModal(props: Props) {
  const { account, onClose } = props;
  const toast = useToast();
  const contextDispatch = useContextDispatch();

  const [deleteLoading, setDeleteLoading] = React.useState(false);

  return (
    <DialogBox
      title="Delete RedGIFs account connection?"
      isOpen={props.isOpen}
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      okButtonTitle={`Delete "${account.username}"`}
      okButtonAction={async () => {
        setDeleteLoading(true);
        const [success, response] = await deleteRedgifsAccount(
          account.username
        );
        setDeleteLoading(false);
        if (success) {
          reloadUserInfo(contextDispatch);
          generateNotification(
            {
              title: "RedGIFs Account Unlinked",
              description: `Removed RedGIFs account "${account.username}" successfully.`,
              type: NotificationType.Success,
              hasClose: true,
            },
            toast
          );
          onClose();
        } else {
          showApiError(toast, "Failed to unlink RedGIFs account", response);
        }
      }}
      okButtonProps={{
        colorScheme: "red",
      }}
      awaiting={deleteLoading}
    >
      <Stack>
        <Text>
          The connection to RedGIFs account{" "}
          <Text as="span" fontWeight={"semibold"}>
            {account.username}
          </Text>{" "}
          will be deleted.
        </Text>
        <Text>This account may be reconnected later.</Text>
      </Stack>
    </DialogBox>
  );
}
