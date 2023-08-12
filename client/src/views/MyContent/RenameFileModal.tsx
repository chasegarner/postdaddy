import { Input, Stack, Text, useToast } from "@chakra-ui/react";
import React from "react";
import { ContentFile, updateContentFilename } from "../../api/content";
import { ManagableDialogProps } from "../../components/ActionDialog";
import DialogBox from "../../components/DialogBox";
import { showApiError } from "../../context/NotificationContext";

interface OwnRenameFileModalProps {
  initialValue: string;
  file: ContentFile;
  onUpdate: (updatedFile: ContentFile) => void;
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
      newFilename.trim(),
    );
    if (success) {
      props.onUpdate(response.file);
      props.onClose();
    } else {
      showApiError(toast, "Failed to update filename", response);
    }
    setLoading(false);
    props.setFileLoading(false);
  }

  const empty = newFilename.trim() === "";
  const containsForwardSlash =
    newFilename.includes("/") || newFilename.includes("\\");
  const greaterThan255 = newFilename.trim().length > 255;
  const validFilename = !empty && !containsForwardSlash && !greaterThan255;

  return (
    <DialogBox
      title="Rename File"
      isOpen={props.isOpen}
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      okButtonTitle="Rename"
      okButtonAction={updateFilename}
      okButtonProps={{
        isDisabled: !validFilename,
      }}
      awaiting={loading}
      modalProps={{ size: "md", initialFocusRef }}
    >
      <Stack>
        <Input
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck="false"
          isInvalid={!validFilename}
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
        {containsForwardSlash && (
          <Text>Filename cannot contain "/" or "\" characters.</Text>
        )}
        {greaterThan255 && (
          <Text>Filename cannot be greater than 255 characters.</Text>
        )}
        {empty && <Text>Filename cannot be empty.</Text>}
      </Stack>
    </DialogBox>
  );
}
