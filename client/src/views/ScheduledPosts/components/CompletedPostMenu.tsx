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

  return (
    <Menu>
      <MenuButton
        as={IconButton}
        icon={<FaEllipsisH />}
        aria-label={`More actions for post "${post.content.title}"`}
        onClick={(e) => e.stopPropagation()}
        variant={"ghost"}
      />
      <Portal>
        <MenuList>
          {post.deleted === true &&
            post.upload !== null &&
            post.upload.deleted !== true && (
              <MenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  pushModal(DeletedUploadedContentModal, {
                    uploadInfo: post.upload!,
                    postId: post.id,
                  });
                }}
              >
                Delete from{" "}
                {
                  thirdPartyUploadserviceNameToUserVisibleName[
                    post.upload.provider
                  ]
                }
                ...
              </MenuItem>
            )}
        </MenuList>
      </Portal>
    </Menu>
  );
}
