import React, { useRef } from "react";
import { ContentFile, updateContentComment } from "../../../api/content";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import DialogBox from "../../../components/DialogBox";
import { truncateStringWithEllipsis } from "../../../utils";
import { Stack, Textarea, useToast } from "@chakra-ui/react";
import { showApiError } from "../../../context/NotificationContext";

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

    const [success, response] = await updateContentComment(file.id, value);

    if (success) {
      updateFile(response.file);
      onClose();
    } else {
      showApiError(toast, "Failed to update comment", response);
    }

    setSubmitting(false);
  };

  return (
    <DialogBox
      title={`Edit comment for ${truncateStringWithEllipsis(
        file.filename,
        25,
      )}`}
      isOpen={isOpen}
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      okButtonTitle="Update Comment"
      okButtonAction={onSubmit}
      awaiting={submitting}
      modalProps={{ initialFocusRef: inputRef }}
    >
      <Stack spacing={3}>
        <Textarea
          ref={inputRef}
          isDisabled={submitting}
          placeholder="(none)"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </Stack>
    </DialogBox>
  );
}
