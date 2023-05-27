import { Button, Collapse, Divider, HStack, Stack } from "@chakra-ui/react";
import React from "react";
import { FaFilter } from "react-icons/fa";
import { FiUpload } from "react-icons/fi";
import { ToggleButton } from "../../components/ToggleButton";
import { ContentSortBy, ContentSortOrder, SortMenu } from "./SortMenu";
import { ContentClassification, ContentFile } from "../../api/content";
import { SingleSelectFilterButton } from "../../components/filter/button/SingleSelectFilterButton";
import { SearchableSingleSelectFilterButton } from "../../components/filter/button/SearchableSingleSelectFilterButton";

const typeOptions = [
  {
    label: "Images",
    value: "image",
  },
  {
    label: "Videos",
    value: "video",
  },
];

const contentClassifications = [
  {
    label: "Not Sensitive (SFW)",
    value: "sfw" satisfies ContentClassification,
  },
  {
    label: "Non-Adult NSFW",
    value: "nsfw" satisfies ContentClassification,
  },
  {
    label: "Adult NSFW",
    value: "adult" satisfies ContentClassification,
  },
];

interface Props {
  onUploadClick: () => void;
  onManageTagsClick: () => void;
  sortBy: ContentSortBy;
  sortOrder: ContentSortOrder;
  contentClassificationFilter: ContentClassification | undefined;
  fileTypeFilter: ContentFile["type"] | undefined;
  onChangeSortBy: (value: ContentSortBy) => void;
  onChangeSortOrder: (value: ContentSortOrder) => void;
  onChangeContentClassificationFilter: (
    value: ContentClassification | undefined
  ) => void;
  onChangeFileTypeFilter: (value: ContentFile["type"] | undefined) => void;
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
            Upload Files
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
          <FilterToolbar
            contentClassificationFilter={props.contentClassificationFilter}
            fileTypeFilter={props.fileTypeFilter}
            onChangeContentClassificationFilter={
              props.onChangeContentClassificationFilter
            }
            onChangeFileTypeFilter={props.onChangeFileTypeFilter}
          />
          <Divider />
        </Collapse>
      </Stack>
    </Stack>
  );
}

interface FilterToolbarProps {
  contentClassificationFilter: ContentClassification | undefined;
  fileTypeFilter: ContentFile["type"] | undefined;
  onChangeContentClassificationFilter: (
    value: ContentClassification | undefined
  ) => void;
  onChangeFileTypeFilter: (value: ContentFile["type"] | undefined) => void;
}

function FilterToolbar(props: FilterToolbarProps) {
  return (
    <HStack flex={1} mx={6} mb={6} spacing={6} justify="space-between">
      <HStack spacing={3} flex={1}>
        <SearchableSingleSelectFilterButton
          unselectedLabel="Tag"
          getOptions={() => []}
          onSelect={() => {}}
        />
        <SingleSelectFilterButton
          unselectedLabel="File type"
          options={typeOptions}
          selectedOption={typeOptions.find(
            (option) => option.value === props.fileTypeFilter
          )}
          onSelect={(option) =>
            props.onChangeFileTypeFilter(option?.value as ContentFile["type"])
          }
        />
        <SingleSelectFilterButton
          unselectedLabel="Content classification"
          options={contentClassifications}
          selectedOption={contentClassifications.find(
            (option) => option.value === props.contentClassificationFilter
          )}
          onSelect={(option) =>
            props.onChangeContentClassificationFilter(
              option?.value as ContentClassification
            )
          }
        />
      </HStack>
    </HStack>
  );
}
