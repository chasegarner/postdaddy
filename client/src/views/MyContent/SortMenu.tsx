import {
  Button,
  Menu,
  MenuButton,
  MenuItem,
  MenuItemOption,
  MenuList,
  MenuOptionGroup,
} from "@chakra-ui/react";
import React from "react";
import { FaSortAmountDown } from "react-icons/fa";

export type ContentSortBy = "name" | "upload_date" | "last_posted";
export type ContentSortOrder = "ascending" | "descending";

interface Props {
  sortByValue: ContentSortBy;
  onChangeSortBy: (sort: ContentSortBy) => void;
  sortOrderValue: ContentSortOrder;
  onChangeSortOrder: (order: ContentSortOrder) => void;
}

export function SortMenu(props: Props) {
  return (
    <Menu>
      <MenuButton as={Button} leftIcon={<FaSortAmountDown />}>
        Sort
      </MenuButton>
      <MenuList>
        <MenuOptionGroup
          defaultValue={props.sortByValue}
          title="Sort By"
          type="radio"
          onChange={(value) =>
            typeof value === "string"
              ? props.onChangeSortBy(value as ContentSortBy)
              : {}
          }
        >
          <MenuItemOption value="name">Name</MenuItemOption>
          <MenuItemOption value="upload_date">Upload Date</MenuItemOption>
          <MenuItemOption value="last_posted">Last Posted Date</MenuItemOption>
        </MenuOptionGroup>
        <MenuOptionGroup
          defaultValue={props.sortOrderValue}
          title="Order"
          type="radio"
          onChange={(value) =>
            typeof value === "string"
              ? props.onChangeSortOrder(value as ContentSortOrder)
              : {}
          }
        >
          <MenuItemOption value="ascending">Ascending</MenuItemOption>
          <MenuItemOption value="descending">Descending</MenuItemOption>
        </MenuOptionGroup>
      </MenuList>
    </Menu>
  );
}
