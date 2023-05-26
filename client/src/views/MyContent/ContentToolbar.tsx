import {
  Button,
  Collapse,
  Divider,
  HStack,
  Stack,
  Text,
} from "@chakra-ui/react";
import React from "react";
import {
  FaExclamationTriangle,
  FaFileAlt,
  FaFilter,
  FaTags,
} from "react-icons/fa";
import { FiUpload } from "react-icons/fi";
import { ToggleButton } from "../../components/ToggleButton";
import { ContentSortBy, ContentSortOrder, SortMenu } from "./SortMenu";
import { RadioPopover } from "../../components/RadioPopover";
import { ContentClassification } from "../../api/content";
import { SingleSelectFilterButton } from "./components/SingleSelectFilterButton";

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
          <FilterToolbar />
          <Divider />
        </Collapse>
      </Stack>
    </Stack>
  );
}

function FilterToolbar() {
  const [selectedOption, setSelectedOption] = React.useState<
    string | undefined
  >();
  const [selectedClassification, setSelectedClassification] = React.useState<
    ContentClassification | undefined
  >();

  return (
    <HStack flex={1} mx={6} mb={6} spacing={6} justify="space-between">
      <HStack spacing={3} flex={1}>
        <Button
          backgroundColor={"transparent"}
          onClick={() => {}}
          leftIcon={<FaTags />}
          borderColor={"chakra-border-color"}
          borderWidth="1px"
          size={"md"}
        >
          {selectedOption === undefined ? "All Tags" : selectedOption}
        </Button>
        <SingleSelectFilterButton
          unselectedLabel="File type"
          options={typeOptions}
          onSelect={(option) => {}}
        />
        <SingleSelectFilterButton
          unselectedLabel="Content classification"
          options={contentClassifications}
          onSelect={(option) => {}}
        />
      </HStack>
    </HStack>
  );
}
