import {
  Button,
  ButtonProps,
  IconButton,
  Menu,
  MenuButton,
  MenuItemOption,
  MenuList,
  MenuOptionGroup,
  Portal,
} from "@chakra-ui/react";
import React from "react";
import { FaSortAmountDown } from "react-icons/fa";
import { useIsDesktop } from "@/hooks/desktop";
import { SortOrder } from "@/views/ScheduledPosts/PostTableView";

export type ContentSortBy = "name" | "upload_date" | "last_posted";
export type ContentSortOrder = "ascending" | "descending";

interface Props {
  sortOrder: SortOrder;
  onChangeSortOrder: (sortOrder: SortOrder) => void;
  size?: ButtonProps["size"];
}

export function SortMenu(props: Props) {
  const isDesktop = useIsDesktop();
  return (
    <Menu>
      {isDesktop && (
        <MenuButton
          as={Button}
          leftIcon={<FaSortAmountDown />}
          size={props.size}
        >
          Sort
        </MenuButton>
      )}
      {!isDesktop && (
        <MenuButton
          aria-label="Sort"
          as={IconButton}
          icon={<FaSortAmountDown />}
          size={props.size}
        />
      )}
      <Portal>
        <MenuList>
          <MenuOptionGroup
            defaultValue={props.sortOrder}
            onChange={(value) =>
              typeof value === "string"
                ? props.onChangeSortOrder(value as SortOrder)
                : {}
            }
            title="Scheduled Date"
            type="radio"
          >
            <MenuItemOption value="ascending">Ascending</MenuItemOption>
            <MenuItemOption value="descending">Descending</MenuItemOption>
          </MenuOptionGroup>
        </MenuList>
      </Portal>
    </Menu>
  );
}
