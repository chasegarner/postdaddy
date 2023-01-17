import { Input, Stack, useToast } from "@chakra-ui/react";
import React from "react";
import { ContentFile, updateContentFilename } from "../../api/content";
import { ManagableDialogProps } from "../../components/ActionDialog";
import DialogBox from "../../components/DialogBox";
import { showApiError } from "../../context/NotificationContext";

interface OwnRenameFileModalProps {
  initialValue: string;
  file: ContentFile;
  fileIndex: number;
  updateFile: (index: number, updatedFile: ContentFile) => void;
  setFileLoading: (loading: boolean) => void;
}

type RenameFileModalProps = ManagableDialogProps & OwnRenameFileModalProps;

export function RenameFileModal(props: RenameFileModalProps) {
  const toast = useToast();
  const [newFilename, setNewFilename] = React.useState(props.initialValue);
  const [loading, setLoading] = React.useState(false);
  const initialFocusRef = React.useRef<any>();

  async function updateFilename() {
    setLoading(true);
    props.setFileLoading(true);
    const [success, response] = await updateContentFilename(
      props.file.id,
      newFilename
    );
    if (success) {
      props.updateFile(props.fileIndex, response.file);
    } else {
      showApiError(toast, "Failed to update filename", response);
    }
    setLoading(false);
    props.setFileLoading(false);
    props.onClose();
  }

  return (
    <DialogBox
      title="Rename File"
      isOpen={props.isOpen}
      onClose={props.onClose}
      okButtonTitle="Rename"
      okButtonAction={updateFilename}
      okButtonProps={{
        isDisabled: newFilename.trim() === "",
      }}
      awaiting={loading}
      modalProps={{ size: "md", initialFocusRef }}
    >
      <Stack>
        <Input
          ref={initialFocusRef}
          value={newFilename}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              updateFilename();
            }
          }}
          onChange={(e) => setNewFilename(e.target.value)}
          readOnly={loading}
        ></Input>
      </Stack>
    </DialogBox>
  );
}
