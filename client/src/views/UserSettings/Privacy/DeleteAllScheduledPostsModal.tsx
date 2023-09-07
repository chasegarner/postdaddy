import React from "react";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import DialogBox from "../../../components/DialogBox";
import { Checkbox, Stack, Text, useToast } from "@chakra-ui/react";
import { deleteAllScheduledPosts } from "../../../api/post";
import {
  NotificationType,
  generateNotification,
  showApiError,
} from "../../../context/NotificationContext";

interface OwnProps {}

type Props = ManagableDialogProps & OwnProps;

export function DeleteAllScheduledPostsModal(props: Props) {
  const { isOpen, onClose, onCloseComplete } = props;
  const toast = useToast();

  const [decisionAcknowledged, setDecisionAcknowledged] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  return (
    <DialogBox
      awaiting={deleting}
      // cancelButtonProps={{
      //   isDisabled: uploadData === undefined,
      // }}
      cancelButtonTitle="Go Back"
      isOpen={isOpen}
      okButtonAction={async () => {
        setDeleting(true);
        const [success, response] = await deleteAllScheduledPosts();

        if (success) {
          generateNotification(
            {
              title: "Post Deletion Confirmed",
              description:
                "All scheduled posts have been queued for deletion. If you have a lot of posts scheduled, it may a minute to see the changes.",
              type: NotificationType.Success,
              hasClose: true,
            },
            toast,
          );
          onClose();
        } else {
          showApiError(toast, "Failed to delete posts", response);
        }

        setDeleting(false);
      }}
      okButtonProps={{
        isDisabled: !decisionAcknowledged,
        colorScheme: "red",
      }}
      okButtonTitle="Delete All Posts"
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      title="Delete all scheduled posts?"
    >
      <Stack spacing={4}>
        <Stack spacing={2}>
          <Text>
            Are you sure you want to delete all of your scheduled posts?
          </Text>
          <Text>
            All of the posts in the queue will be deleted. This operation cannot
            be reversed.
          </Text>
        </Stack>
        <Checkbox
          isChecked={decisionAcknowledged}
          onChange={(e) => setDecisionAcknowledged(e.target.checked)}
        >
          I acknowledge that deleted posts cannot be recovered.
        </Checkbox>
      </Stack>
    </DialogBox>
  );
}
