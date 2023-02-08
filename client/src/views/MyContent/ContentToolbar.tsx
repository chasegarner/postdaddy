import { Button, Collapse, Divider, HStack, Stack } from "@chakra-ui/react";
import React from "react";
import { FaFilter, FaTags } from "react-icons/fa";
import { FiUpload } from "react-icons/fi";
import { MultiSelectDropdown } from "../../components/MultiSelectDropdown";
import { ToggleButton } from "../../components/ToggleButton";
import { ContentSortBy, ContentSortOrder, SortMenu } from "./SortMenu";

interface Props {
  onUploadClick: () => void;
  onManageTagsClick: () => void;
  sortBy: ContentSortBy;
  sortOrder: ContentSortOrder;
  onChangeSortBy: (value: ContentSortBy) => void;
  onChangeSortOrder: (value: ContentSortOrder) => void;
}

export function ContentToolbar(props: Props) {
  const [filterToolbarOpen, setFilterToolbarOpen] = React.useState(false);

  return (
    <Stack>
      <HStack m={6} justify={"space-between"}>
        <HStack>
          <Button
            leftIcon={<FiUpload />}
            colorScheme={"blue"}
            onClick={props.onUploadClick}
          >
            Upload
          </Button>
          <Button leftIcon={<FaTags />} onClick={props.onManageTagsClick}>
            Manage Tags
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
            initialState={filterToolbarOpen}
            leftIcon={<FaFilter />}
            onOn={() => setFilterToolbarOpen(true)}
            onOff={() => setFilterToolbarOpen(false)}
          >
            Filters
          </ToggleButton>
        </HStack>
      </HStack>
      <Stack spacing={0}>
        <Collapse in={filterToolbarOpen} animateOpacity>
          <FilterToolbar />
          <Divider />
        </Collapse>
      </Stack>
    </Stack>
  );
}

function FilterToolbar() {
  return (
    <HStack
      width={"100%"}
      spacing={6}
      borderTop={"1px"}
      borderColor={"chakra-border-color"}
      justify="space-between"
    >
      <HStack spacing={0} flex={1}>
        <MultiSelectDropdown
          flex={1}
          title="Tags"
          options={[]}
          selectedOptions={[]}
          onOptionsChange={() => {}}
        />
      </HStack>
      <HStack pr="6">
        <Button
          fontWeight={"semibold"}
          size={"sm"}
          colorScheme={"blue"}
          variant="link"
        >
          Clear all
        </Button>
      </HStack>
    </HStack>
  );
}
