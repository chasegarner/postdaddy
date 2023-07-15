import { Button, Collapse, Divider, HStack, Stack } from "@chakra-ui/react";
import React from "react";
import { FaFilter } from "react-icons/fa";
import { FiUpload } from "react-icons/fi";
import { ToggleButton } from "../../components/ToggleButton";
import { SortMenu } from "./SortMenu";
import { ContentClassification, ContentFile } from "../../api/content";
import { SingleSelectFilterButton } from "../../components/filter/button/SingleSelectFilterButton";
import { SearchableSingleSelectFilterButton } from "../../components/filter/button/SearchableSingleSelectFilterButton";
import { useIsDesktop } from "../../hooks/desktop";
import { ContentSortBy, ContentSortOrder } from "./paging";

const typeOptions = [
  {
    label: "Images",
    value: "image",
  },
  {
    label: "Animated Images",
    value: "animation",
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
  onUploadClick?: () => void;
  allTags: string[];
  sortBy: ContentSortBy;
  sortOrder: ContentSortOrder;
  contentClassificationFilter: ContentClassification | undefined;
  fileTypeFilter: ContentFile["type"] | undefined;
  tagFilter: string | undefined;
  onChangeSortBy: (value: ContentSortBy) => void;
  onChangeSortOrder: (value: ContentSortOrder) => void;
  onChangeContentClassificationFilter: (
    value: ContentClassification | undefined
  ) => void;
  onChangeFileTypeFilter: (value: ContentFile["type"] | undefined) => void;
  onChangeTagFilter: (value: string | undefined) => void;
  filtersEnabled: boolean;
  clearAllFilters: () => void;
}

export function ContentToolbar(props: Props) {
  const [filterToolbarOpen, setFilterToolbarOpen] = React.useState(
    props.contentClassificationFilter !== undefined ||
      props.fileTypeFilter !== undefined ||
      props.tagFilter !== undefined
  );
  const isDesktop = useIsDesktop();

  return (
    <Stack>
      <HStack
        mx={isDesktop ? 6 : 4}
        mt={6}
        mb={isDesktop ? 6 : 3}
        justify={"space-between"}
      >
        <HStack>
          {props.onUploadClick !== undefined && (
            <Button
              size={isDesktop ? "md" : "sm"}
              leftIcon={<FiUpload />}
              colorScheme={"blue"}
              onClick={props.onUploadClick}
            >
              {isDesktop ? "Upload Files" : "Upload"}
            </Button>
          )}
        </HStack>
        <HStack>
          <SortMenu
            size={isDesktop ? "md" : "sm"}
            sortByValue={props.sortBy}
            sortOrderValue={props.sortOrder}
            onChangeSortBy={props.onChangeSortBy}
            onChangeSortOrder={props.onChangeSortOrder}
          />
          <ToggleButton
            size={isDesktop ? "md" : "sm"}
            initialState={filterToolbarOpen}
            icon={<FaFilter />}
            onOn={() => setFilterToolbarOpen(true)}
            onOff={() => setFilterToolbarOpen(false)}
            aria-label="Filters"
          >
            {isDesktop ? "Filters" : undefined}
          </ToggleButton>
        </HStack>
      </HStack>
      <Stack spacing={0}>
        <Collapse in={filterToolbarOpen} animateOpacity>
          <FilterToolbar
            allTags={props.allTags}
            contentClassificationFilter={props.contentClassificationFilter}
            fileTypeFilter={props.fileTypeFilter}
            tagFilter={props.tagFilter}
            onChangeContentClassificationFilter={
              props.onChangeContentClassificationFilter
            }
            onChangeFileTypeFilter={props.onChangeFileTypeFilter}
            onChangeTagFilter={props.onChangeTagFilter}
            filtersEnabled={props.filtersEnabled}
            clearAllFilters={props.clearAllFilters}
          />
          <Divider />
        </Collapse>
      </Stack>
    </Stack>
  );
}

interface FilterToolbarProps {
  allTags: string[];
  contentClassificationFilter: ContentClassification | undefined;
  fileTypeFilter: ContentFile["type"] | undefined;
  tagFilter: string | undefined;
  onChangeContentClassificationFilter: (
    value: ContentClassification | undefined
  ) => void;
  onChangeFileTypeFilter: (value: ContentFile["type"] | undefined) => void;
  onChangeTagFilter: (value: string | undefined) => void;
  filtersEnabled: boolean;
  clearAllFilters: () => void;
}

function FilterToolbar(props: FilterToolbarProps) {
  const isDesktop = useIsDesktop();

  return (
    <HStack flex={1} mx={6} mb={6} spacing={6} justify="space-between">
      <Stack direction={isDesktop ? "row" : "column"} spacing={3} flex={1}>
        <SearchableSingleSelectFilterButton
          size={isDesktop ? "md" : "sm"}
          unselectedLabel="Tag"
          selectedOption={
            props.tagFilter === undefined
              ? undefined
              : { label: props.tagFilter, value: props.tagFilter }
          }
          getOptions={(query) => {
            if (query.trim() === "") {
              return props.allTags.slice(0, 5).map((tag) => {
                return { label: tag, value: tag };
              });
            }
            const resolvedQuery = query.toLowerCase().trim();
            return props.allTags
              .filter((value) => value.startsWith(resolvedQuery))
              .slice(0, 10)
              .map((tag) => {
                return { label: tag, value: tag };
              });
          }}
          onSelect={(option) => props.onChangeTagFilter(option?.value)}
        />
        <SingleSelectFilterButton
          size={isDesktop ? "md" : "sm"}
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
          size={isDesktop ? "md" : "sm"}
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
        {props.filtersEnabled && (
          <Button
            size={isDesktop ? "md" : "sm"}
            variant="ghost"
            onClick={props.clearAllFilters}
          >
            Clear all
          </Button>
        )}
      </Stack>
    </HStack>
  );
}

export function SmallSortFilter(props: Props) {
  return (
    <HStack flex={1} mb={6} spacing={6} justify="space-between" align={"top"}>
      <Stack
        rowGap={"10px"}
        wrap={"wrap"}
        direction={"row"}
        spacing={3}
        flex={1}
      >
        <SearchableSingleSelectFilterButton
          size={"sm"}
          unselectedLabel="Tag"
          selectedOption={
            props.tagFilter === undefined
              ? undefined
              : { label: props.tagFilter, value: props.tagFilter }
          }
          getOptions={(query) => {
            if (query.trim() === "") {
              return props.allTags.slice(0, 5).map((tag) => {
                return { label: tag, value: tag };
              });
            }
            const resolvedQuery = query.toLowerCase().trim();
            return props.allTags
              .filter((value) => value.startsWith(resolvedQuery))
              .slice(0, 10)
              .map((tag) => {
                return { label: tag, value: tag };
              });
          }}
          onSelect={(option) => props.onChangeTagFilter(option?.value)}
        />
        <SingleSelectFilterButton
          size={"sm"}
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
          size={"sm"}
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
        {props.filtersEnabled && (
          <Button size={"sm"} variant="ghost" onClick={props.clearAllFilters}>
            Clear all
          </Button>
        )}
      </Stack>
      <Stack>
        <SortMenu
          size={"sm"}
          sortByValue={props.sortBy}
          sortOrderValue={props.sortOrder}
          onChangeSortBy={props.onChangeSortBy}
          onChangeSortOrder={props.onChangeSortOrder}
          noLabel={true}
          placement={"bottom-end"}
        />
      </Stack>
    </HStack>
  );
}
