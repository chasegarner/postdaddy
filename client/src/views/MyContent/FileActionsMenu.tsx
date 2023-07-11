import {
  IconButton,
  Menu,
  MenuButton,
  MenuDivider,
  MenuItem,
  MenuList,
  Portal,
} from "@chakra-ui/react";
import React from "react";
import { FaEllipsisH } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { ContentFile } from "../../api/content";
import { useActionModal } from "../../components/ActionDialog";
import { Paths } from "../../routes";
import { EditFileTagsModal } from "./EditFileTagsModal";
import { RenameFileModal } from "./RenameFileModal";
import { FileDeleteModal } from "./components/FileDeleteModal";
import { FileContentClassificationModal } from "./components/FileContentClassificationModal";
import { FileCommentModal } from "./components/FileCommentModal";
import { useIsDesktop } from "../../hooks/desktop";

interface Props {
  file: ContentFile;
  onUpdateFile: (updatedFile: ContentFile) => void;
  onDeleteFile: (file: ContentFile) => void;
  setFileLoading: (loading: boolean) => void;
  allTags?: string[];
  onAddTag?: (file: ContentFile, tag: string) => void;
  onDeleteTag?: (file: ContentFile, tag: string) => void;
}

export function FileActionsMenu(props: Props) {
  const {
    file,
    allTags,
    onUpdateFile,
    onDeleteFile,
    setFileLoading,
    onAddTag,
    onDeleteTag,
  } = props;
  const isDesktop = useIsDesktop();
  const navigate = useNavigate();
  const { pushModal } = useActionModal();

  return (
    <Menu placement="bottom-end">
      <MenuButton
        as={IconButton}
        icon={<FaEllipsisH />}
        aria-label={`See more for ${props.file.filename}`}
        onClick={(e) => e.stopPropagation()}
        variant={isDesktop ? "solid" : "ghost"}
      />
      <Portal>
        <MenuList>
          <MenuItem
            onClick={(e) => {
              e.stopPropagation();
              navigate(Paths.CreatePost + `?content=${file.id}`);
            }}
          >
            Create new post
          </MenuItem>
          <MenuDivider />
          <MenuItem
            onClick={(e) => {
              e.stopPropagation();
              navigate(Paths.ScheduledPosts + `?file=${file.id}`);
            }}
          >
            View scheduled posts
          </MenuItem>
          {/* <MenuItem>Edit image...</MenuItem> */}
          <MenuDivider />
          <MenuItem
            onClick={(e) => {
              e.stopPropagation();
              pushModal(RenameFileModal, {
                initialValue: file.filename,
                file,
                onUpdate: onUpdateFile,
                setFileLoading,
              });
            }}
          >
            Rename...
          </MenuItem>
          <MenuItem
            onClick={(e) => {
              e.stopPropagation();
              pushModal(EditFileTagsModal, {
                file: file,
                allTags: allTags,
                onAddTag: onAddTag,
                onDeleteTag: onDeleteTag,
              });
            }}
          >
            Update tags...
          </MenuItem>
          <MenuItem
            onClick={(e) => {
              e.stopPropagation();
              pushModal(FileContentClassificationModal, {
                file,
                updateFile: onUpdateFile,
              });
            }}
          >
            Change classification...
          </MenuItem>
          <MenuItem
            onClick={(e) => {
              e.stopPropagation();
              pushModal(FileCommentModal, {
                file,
                updateFile: onUpdateFile,
              });
            }}
          >
            Update comment...
          </MenuItem>
          <MenuDivider />
          <MenuItem
            onClick={(e) => {
              e.stopPropagation();
              window.open(file.url);
            }}
          >
            Download
          </MenuItem>
          {file.url !== file.original_url && (
            <MenuItem
              onClick={(e) => {
                e.stopPropagation();
                window.open(file.original_url);
              }}
            >
              Download original
            </MenuItem>
          )}
          <MenuItem
            onClick={(e) => {
              e.stopPropagation();
              pushModal(FileDeleteModal, {
                file: props.file,
                onDelete: () => onDeleteFile(props.file),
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
