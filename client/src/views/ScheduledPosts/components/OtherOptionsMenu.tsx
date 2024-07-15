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
import { useIsDesktop } from "@/hooks/desktop";
import { SortOrder } from "@/views/ScheduledPosts/PostTableView";
import { FaEllipsis } from "react-icons/fa6";
import { useActionModal } from "@/components/ActionDialog";
import { DeleteAllScheduledPostsModal } from "@/views/UserSettings/Preferences/Privacy/DeleteAllScheduledPostsModal";

export type ContentSortBy = "name" | "upload_date" | "last_posted";
export type ContentSortOrder = "ascending" | "descending";

interface Props {
  size?: ButtonProps["size"];
}

export function OtherOptionsMenu(props: Props) {
  const { size } = props;
  const isDesktop = useIsDesktop();

  const { pushModal } = useActionModal();

  return (
    <Menu placement="bottom-end">
      <MenuButton
        aria-label="Other options"
        as={IconButton}
        icon={<FaEllipsis />}
        size={size}
      />
      <Portal>
        <MenuList>
          <MenuItem onClick={() => pushModal(DeleteAllScheduledPostsModal, {})}>
            Delete all scheduled posts...
          </MenuItem>
        </MenuList>
      </Portal>
    </Menu>
  );
}
