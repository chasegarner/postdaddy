import { Stack, Text, useToast } from "@chakra-ui/react";
import React from "react";
import { ContentFile, deleteFiles } from "../../../api/content";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import DialogBox from "../../../components/DialogBox";
import {
  NotificationType,
  generateNotification,
  showApiError,
} from "../../../context/NotificationContext";
import { truncateStringWithEllipsis } from "../../../utils";

interface OwnProps {
  file: ContentFile;
  onDelete: () => void;
}

type Props = ManagableDialogProps & OwnProps;

export function FileDeleteModal(props: Props) {
  const toast = useToast();
  const [loading, setLoading] = React.useState(false);
  const initialFocusRef = React.useRef<any>();

  async function deleteFile() {
    setLoading(true);
    const [success, response] = await deleteFiles([props.file.id]);
    if (success) {
      generateNotification(
        {
          title: "File Deleted",
          description: `File "${truncateStringWithEllipsis(
            props.file.filename,
            28
          )}" was deleted successfully.`,
          type: NotificationType.Success,
          hasClose: true,
        },
        toast
      );
      props.onDelete();
    } else {
      showApiError(toast, "Failed to delete file", response);
    }
    setLoading(false);
    props.onClose();
  }

  return (
    <DialogBox
      title="Confirm Delete"
      isOpen={props.isOpen}
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      okButtonTitle="Delete File"
      okButtonAction={deleteFile}
      okButtonProps={{
        colorScheme: "red",
      }}
      cancelButtonTitle="Keep File"
      awaiting={loading}
      modalProps={{ initialFocusRef }}
    >
      <Stack>
        <Text>Delete file {`${props.file.filename}`}?</Text>
      </Stack>
    </DialogBox>
  );
}
