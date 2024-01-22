import React, { useRef } from "react";
import { ContentFile, updateContentComment } from "../../../api/content";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import DialogBox from "../../../components/DialogBox";
import { Stack, Textarea, useToast } from "@chakra-ui/react";
import { showErrorNotification } from "../../../context/NotificationContext";
import { truncateStringWithEllipsis } from "../../../utilities/string";

interface OwnProps {
  file: ContentFile;
  updateFile: (file: ContentFile) => void;
}

type Props = ManagableDialogProps & OwnProps;

export function FileCommentModal(props: Props) {
  const { file, updateFile, isOpen, onClose, onCloseComplete } = props;
  const toast = useToast();

  const [value, setValue] = React.useState(file.comment);
  const [submitting, setSubmitting] = React.useState(false);

  const inputRef = useRef<HTMLTextAreaElement>(null);

  const onSubmit = async () => {
    setSubmitting(true);

    const [success, response] = await updateContentComment(
      file.id,
      value.trim(),
    );

    if (success) {
      updateFile(response.file);
      onClose();
    } else {
      showErrorNotification(toast, "Failed to update comment", response);
    }

    setSubmitting(false);
  };

  return (
    <DialogBox
      awaiting={submitting}
      isOpen={isOpen}
      modalProps={{ initialFocusRef: inputRef }}
      okButtonAction={onSubmit}
      okButtonTitle="Update Comment"
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      title={`Edit comment for ${truncateStringWithEllipsis(
        file.filename,
        25,
      )}`}
    >
      <Stack spacing={3}>
        <Textarea
          isDisabled={submitting}
          onChange={(e) => setValue(e.target.value)}
          placeholder="(none)"
          ref={inputRef}
          value={value}
        />
      </Stack>
    </DialogBox>
  );
}
