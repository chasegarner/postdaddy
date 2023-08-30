import {
  Button,
  ButtonProps,
  IconButton,
  Menu,
  MenuButton,
  MenuItemOption,
  MenuList,
  MenuOptionGroup,
  MenuProps,
  Portal,
} from "@chakra-ui/react";
import React from "react";
import { FaSortAmountDown } from "react-icons/fa";
import { useIsDesktop } from "../../hooks/desktop";
import { ContentSortBy, ContentSortOrder } from "./paging";

interface Props {
  sortByValue: ContentSortBy;
  onChangeSortBy: (sort: ContentSortBy) => void;
  sortOrderValue: ContentSortOrder;
  onChangeSortOrder: (order: ContentSortOrder) => void;
  size?: ButtonProps["size"];
  noLabel?: boolean;
  placement?: MenuProps["placement"];
}

export function SortMenu(props: Props) {
  const isDesktop = useIsDesktop();

  const useLabel = props.noLabel !== true && isDesktop;

  return (
    <Menu placement={props.placement}>
      {useLabel && (
        <MenuButton
          as={Button}
          leftIcon={<FaSortAmountDown />}
          size={props.size}
        >
          Sort
        </MenuButton>
      )}
      {!useLabel && (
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
            defaultValue={props.sortByValue}
            onChange={(value) =>
              typeof value === "string"
                ? props.onChangeSortBy(value as ContentSortBy)
                : {}
            }
            title="Sort By"
            type="radio"
          >
            <MenuItemOption value="name">Name</MenuItemOption>
            <MenuItemOption value="upload_date">Upload Date</MenuItemOption>
            <MenuItemOption value="last_posted">
              Last Posted Date
            </MenuItemOption>
          </MenuOptionGroup>
          <MenuOptionGroup
            defaultValue={props.sortOrderValue}
            onChange={(value) =>
              typeof value === "string"
                ? props.onChangeSortOrder(value as ContentSortOrder)
                : {}
            }
            title="Order"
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
