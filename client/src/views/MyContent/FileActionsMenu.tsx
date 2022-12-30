import {
  IconButton,
  Input,
  Menu,
  MenuButton,
  MenuDivider,
  MenuItem,
  MenuList,
  Portal,
  Stack,
  useToast,
} from "@chakra-ui/react";
import React, { useRef } from "react";
import { FaEllipsisH } from "react-icons/fa";
import {
  ContentFile,
  updateContentFilename,
  updateContentNsfw,
} from "../../api/content";
import {
  useActionModal,
  ManagableDialogProps,
} from "../../components/ActionDialog";
import DialogBox from "../../components/DialogBox";
import { showApiError } from "../../context/NotificationContext";

interface Props {
  file: ContentFile;
  updateFile: (updatedFile: ContentFile) => void;
  setFileLoading: (loading: boolean) => void;
}

export function FileActionsMenu(props: Props) {
  const { file, updateFile, setFileLoading } = props;
  const toast = useToast();
  const { pushModal } = useActionModal();

  return (
    <Menu>
      <MenuButton
        as={IconButton}
        icon={<FaEllipsisH />}
        aria-label={`See more for ${props.file.filename}`}
      />
      <Portal>
        <MenuList>
          <MenuItem>Create new post...</MenuItem>
          <MenuItem>Edit image...</MenuItem>
          <MenuDivider />
          <MenuItem
            onClick={() => {
              pushModal(RenameFileModal, {
                initialValue: file.filename,
                file,
                updateFile,
                setFileLoading,
              });
            }}
          >
            Rename...
          </MenuItem>
          <MenuItem
            onClick={async () => {
              setFileLoading(true);
              const [success, response] = await updateContentNsfw(
                file.id,
                !file.nsfw
              );
              if (success) {
                updateFile(response.file);
              } else {
                showApiError(toast, "Failed to update NSFW status", response);
              }
              setFileLoading(false);
            }}
          >
            {file.nsfw ? "Unmark as NSFW" : "Mark as NSFW"}
          </MenuItem>
          <MenuDivider />
          <MenuItem>Download</MenuItem>
          <MenuItem>Delete</MenuItem>
        </MenuList>
      </Portal>
    </Menu>
  );
}

interface OwnRenameFileModalProps {
  initialValue: string;
  file: ContentFile;
  updateFile: (updatedFile: ContentFile) => void;
  setFileLoading: (loading: boolean) => void;
}

type RenameFileModalProps = ManagableDialogProps & OwnRenameFileModalProps;

function RenameFileModal(props: RenameFileModalProps) {
  const toast = useToast();
  const [newFilename, setNewFilename] = React.useState(props.initialValue);
  const [loading, setLoading] = React.useState(false);
  const initialFocusRef = useRef<any>();

  async function updateFilename() {
    setLoading(true);
    props.setFileLoading(true);
    const [success, response] = await updateContentFilename(
      props.file.id,
      newFilename
    );
    if (success) {
      props.updateFile(response.file);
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
      okButtonTitle="Update Post"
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
