import {
  Button,
  ButtonProps,
  IconButton,
  Menu,
  MenuButton,
  MenuItem,
  MenuItemOption,
  MenuList,
  MenuOptionGroup,
  Portal,
} from "@chakra-ui/react";
import React from "react";
import { useIsDesktop } from "../../../hooks/desktop";
import { SortOrder } from "../PostTableView";
import { FaEllipsis } from "react-icons/fa6";
import { useActionModal } from "../../../components/ActionDialog";
import { DeleteAllScheduledPostsModal } from "./DeleteAllScheduledPostsModal";

export type ContentSortBy = "name" | "upload_date" | "last_posted";
export type ContentSortOrder = "ascending" | "descending";

interface Props {
  reloadPosts: () => void;
  size?: ButtonProps["size"];
}

export function OtherOptionsMenu(props: Props) {
  const { reloadPosts, size } = props;
  const isDesktop = useIsDesktop();

  const { pushModal } = useActionModal();

  return (
    <Menu>
      <MenuButton
        aria-label="Other options"
        as={IconButton}
        icon={<FaEllipsis />}
        size={size}
      />
      <Portal>
        <MenuList>
          <MenuItem
            onClick={() =>
              pushModal(DeleteAllScheduledPostsModal, { reloadPosts })
            }
          >
            Delete all scheduled posts...
          </MenuItem>
        </MenuList>
      </Portal>
    </Menu>
  );
}
