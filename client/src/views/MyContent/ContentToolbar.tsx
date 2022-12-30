import { Button, Divider, HStack, Stack } from "@chakra-ui/react";
import React from "react";
import { FaFilter } from "react-icons/fa";
import { FiUpload } from "react-icons/fi";
import { ToggleButton } from "../../components/ToggleButton";
import { ContentSortBy, ContentSortOrder, SortMenu } from "./SortMenu";

interface Props {
  onUploadClick: () => void;
  sortBy: ContentSortBy;
  sortOrder: ContentSortOrder;
  onChangeSortBy: (value: ContentSortBy) => void;
  onChangeSortOrder: (value: ContentSortOrder) => void;
}

export function ContentToolbar(props: Props) {
  return (
    <Stack spacing={6}>
      <HStack justify={"space-between"}>
        <HStack>
          <Button
            leftIcon={<FiUpload />}
            colorScheme={"blue"}
            onClick={props.onUploadClick}
          >
            Upload
          </Button>
        </HStack>
        <HStack>
          <SortMenu
            sortByValue={props.sortBy}
            sortOrderValue={props.sortOrder}
            onChangeSortBy={props.onChangeSortBy}
            onChangeSortOrder={props.onChangeSortOrder}
          />
          <ToggleButton
            leftIcon={<FaFilter />}
            onOn={() => {}}
            onOff={() => {}}
          >
            Filters
          </ToggleButton>
        </HStack>
      </HStack>
      <Divider />
    </Stack>
  );
}
