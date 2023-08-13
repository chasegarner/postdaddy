import {
  IconButton,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Portal,
} from "@chakra-ui/react";
import React from "react";
import { FaEllipsisH } from "react-icons/fa";
import { useActionModal } from "../../../components/ActionDialog";
import { CompletedPostRow } from "../../../model/posts";
import {
  DeletedUploadedContentModal,
  thirdPartyUploadserviceNameToUserVisibleName,
} from "./DeleteUploadedContentModal";

interface Props {
  post: CompletedPostRow;
  updatePost: (post: CompletedPostRow) => void;
}

export function CompletedPostMenu(props: Props) {
  const { post } = props;
  const { pushModal } = useActionModal();

  if (post.upload === null) {
    return null;
  }

  return (
    <Menu>
      <MenuButton
        aria-label={`More actions for post "${post.content.title}"`}
        as={IconButton}
        fontSize="1.25rem"
        icon={<FaEllipsisH />}
        onClick={(e) => e.stopPropagation()}
        size="sm"
        variant="ghost"
      />
      <Portal>
        <MenuList>
          <MenuItem
            isDisabled={post.upload.deleted}
            onClick={(e) => {
              e.stopPropagation();
              pushModal(DeletedUploadedContentModal, {
                uploadInfo: post.upload!,
                postId: post.id,
              });
            }}
          >
            Delete from{" "}
            {thirdPartyUploadserviceNameToUserVisibleName[post.upload.provider]}
            ...
          </MenuItem>
        </MenuList>
      </Portal>
    </Menu>
  );
}
