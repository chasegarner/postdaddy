import { Input, Stack, Text, useToast } from "@chakra-ui/react";
import React from "react";
import { ContentFile, updateContentFilename } from "../../api/content";
import { ManagableDialogProps } from "../../components/ActionDialog";
import DialogBox from "../../components/DialogBox";
import { showErrorNotification } from "../../context/NotificationContext";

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
      showErrorNotification(toast, "Failed to update filename", response);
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
      awaiting={loading}
      isOpen={props.isOpen}
      modalProps={{ size: "md", initialFocusRef }}
      okButtonAction={updateFilename}
      okButtonProps={{
        isDisabled: !validFilename,
      }}
      okButtonTitle="Rename"
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      title="Rename File"
    >
      <Stack>
        <Input
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          isInvalid={!validFilename}
          onChange={(e) => setNewFilename(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              updateFilename();
            }
          }}
          readOnly={loading}
          ref={initialFocusRef}
          spellCheck="false"
          value={newFilename}
        />
        {containsForwardSlash && (
          <Text>
            Filename cannot contain &quot;/&quot; or &quot;\&quot; characters.
          </Text>
        )}
        {greaterThan255 && (
          <Text>Filename cannot be greater than 255 characters.</Text>
        )}
        {empty && <Text>Filename cannot be empty.</Text>}
      </Stack>
    </DialogBox>
  );
}
