import {
  IconButton,
  Menu,
  MenuButton,
  MenuDivider,
  MenuItem,
  MenuList,
  Portal,
  useToast,
} from "@chakra-ui/react";
import React, { useRef } from "react";
import { FaEllipsisH } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import {
  ContentFile,
  deleteFiles,
  ContentTag,
  updateContentNsfw,
} from "../../api/content";
import { useActionModal } from "../../components/ActionDialog";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../context/NotificationContext";
import { Paths } from "../../routes";
import { EditFileTagsModal } from "./EditFileTagsModal";
import { RenameFileModal } from "./RenameFileModal";

interface Props {
  file: ContentFile;
  fileIndex: number;
  updateFile: (index: number, updatedFile: ContentFile) => void;
  deleteFile: (index: number) => void;
  setFileLoading: (loading: boolean) => void;
  tags: ContentTag[] | undefined;
  createTag: (name: string) => Promise<boolean>;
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
        onClick={(e) => e.stopPropagation()}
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
          {/* <MenuItem>Edit image...</MenuItem> */}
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
            onClick={() =>
              pushModal(EditFileTagsModal, {
                targetFile: file,
                allTags: props.tags,
                createTag: props.createTag,
              })
            }
          >
            Update tags...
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
                actionButtonText: `Delete File`,
                actionButtonProps: { colorScheme: "red" },
                cancelButtonText: "Keep File",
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
