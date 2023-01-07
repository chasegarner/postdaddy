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
import { useNavigate } from "react-router-dom";
import {
  ContentFile,
  deleteFiles,
  updateContentFilename,
  updateContentNsfw,
} from "../../api/content";
import {
  useActionModal,
  ManagableDialogProps,
} from "../../components/ActionDialog";
import DialogBox from "../../components/DialogBox";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../context/NotificationContext";
import { Paths } from "../../routes";

interface Props {
  file: ContentFile;
  fileIndex: number;
  updateFile: (index: number, updatedFile: ContentFile) => void;
  deleteFile: (index: number) => void;
  setFileLoading: (loading: boolean) => void;
}

export function FileActionsMenu(props: Props) {
  const { file, fileIndex, updateFile, setFileLoading } = props;
  const toast = useToast();
  const navigate = useNavigate();
  const { showModal, pushModal } = useActionModal();

  return (
    <Menu>
      <MenuButton
        as={IconButton}
        icon={<FaEllipsisH />}
        aria-label={`See more for ${props.file.filename}`}
      />
      <Portal>
        <MenuList>
          <MenuItem
            onClick={() => {
              navigate(Paths.CreatePost + `?content=${file.id}`);
            }}
          >
            Create new post...
          </MenuItem>
          <MenuItem>Edit image...</MenuItem>
          <MenuDivider />
          <MenuItem
            onClick={() => {
              pushModal(RenameFileModal, {
                initialValue: file.filename,
                file,
                fileIndex,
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
                updateFile(fileIndex, response.file);
              } else {
                showApiError(toast, "Failed to update NSFW status", response);
              }
              setFileLoading(false);
            }}
          >
            {file.nsfw ? "Unmark as NSFW" : "Mark as NSFW"}
          </MenuItem>
          <MenuDivider />
          <MenuItem onClick={() => window.open(file.url)}>Download</MenuItem>
          {file.url !== file.original_url && (
            <MenuItem onClick={() => window.open(file.original_url)}>
              Download original
            </MenuItem>
          )}
          <MenuItem
            onClick={() => {
              showModal({
                title: "Confirm Delete",
                children: <>Delete file {`${file.filename}`}?</>,
                action: async (close, setLoading) => {
                  setLoading(true);
                  const [success, response] = await deleteFiles([file.id]);
                  if (success) {
                    generateNotification(
                      {
                        title: "File delete successfully",
                        description: `File "${file.filename}" was deleted successfully.`,
                        type: NotificationType.Success,
                        hasClose: true,
                      },
                      toast
                    );
                    props.deleteFile(fileIndex);
                  } else {
                    showApiError(toast, "Failed to delete file", response);
                  }
                  setLoading(false);
                  close();
                },
                actionButtonText: `Delete "${file.filename}"`,
                actionButtonProps: { colorScheme: "red" },
              });
            }}
          >
            Delete
          </MenuItem>
        </MenuList>
      </Portal>
    </Menu>
  );
}

interface OwnRenameFileModalProps {
  initialValue: string;
  file: ContentFile;
  fileIndex: number;
  updateFile: (index: number, updatedFile: ContentFile) => void;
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
