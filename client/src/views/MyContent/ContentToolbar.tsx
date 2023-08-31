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
import { ProxyActionFilterButton } from "../../components/filter/button/ProxyActionFilterButton";
import { useActionModal } from "../../components/ActionDialog";
import { SubmissionStatusSelectModal } from "./components/SubmissionStatusSelectModal";
import { RedditSubmissionFilter } from "../../hooks/files";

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
  redditSubmissionFilter: RedditSubmissionFilter | undefined;
  onChangeSortBy: (value: ContentSortBy) => void;
  onChangeSortOrder: (value: ContentSortOrder) => void;
  onChangeContentClassificationFilter: (
    value: ContentClassification | undefined,
  ) => void;
  onChangeFileTypeFilter: (value: ContentFile["type"] | undefined) => void;
  onChangeTagFilter: (value: string | undefined) => void;
  onChangeRedditSubmissionFilter: (
    filter: RedditSubmissionFilter | undefined,
  ) => void;
  filtersEnabled: boolean;
  clearAllFilters: () => void;
  filterToolbarOpen: boolean;
  setFilterToolbarOpen: (open: boolean) => void;
  disableSortMenuPortal?: boolean;
}

export function ContentToolbar(props: Props) {
  const isDesktop = useIsDesktop();

  return (
    <Stack>
      <HStack
        justify="space-between"
        mb={isDesktop ? 6 : 3}
        mt={6}
        mx={isDesktop ? 6 : 4}
      >
        <HStack>
          {props.onUploadClick !== undefined && (
            <Button
              colorScheme="blue"
              leftIcon={<FiUpload />}
              onClick={props.onUploadClick}
              size={isDesktop ? "md" : "sm"}
            >
              {isDesktop ? "Upload Files" : "Upload"}
            </Button>
          )}
        </HStack>
        <HStack>
          <SortMenu
            onChangeSortBy={props.onChangeSortBy}
            onChangeSortOrder={props.onChangeSortOrder}
            size={isDesktop ? "md" : "sm"}
            sortByValue={props.sortBy}
            sortOrderValue={props.sortOrder}
          />
          <ToggleButton
            aria-label="Filters"
            icon={<FaFilter />}
            initialState={props.filterToolbarOpen}
            onOff={() => props.setFilterToolbarOpen(false)}
            onOn={() => props.setFilterToolbarOpen(true)}
            size={isDesktop ? "md" : "sm"}
          >
            {isDesktop ? "Filters" : undefined}
          </ToggleButton>
        </HStack>
      </HStack>
      <Stack spacing={0}>
        <Collapse animateOpacity in={props.filterToolbarOpen}>
          <FilterToolbar
            allTags={props.allTags}
            clearAllFilters={props.clearAllFilters}
            contentClassificationFilter={props.contentClassificationFilter}
            fileTypeFilter={props.fileTypeFilter}
            redditSubmissionFilter={props.redditSubmissionFilter}
            filtersEnabled={props.filtersEnabled}
            onChangeContentClassificationFilter={
              props.onChangeContentClassificationFilter
            }
            onChangeFileTypeFilter={props.onChangeFileTypeFilter}
            onChangeTagFilter={props.onChangeTagFilter}
            onChangeRedditSubmissionFilter={
              props.onChangeRedditSubmissionFilter
            }
            tagFilter={props.tagFilter}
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
  redditSubmissionFilter: RedditSubmissionFilter | undefined;
  onChangeContentClassificationFilter: (
    value: ContentClassification | undefined,
  ) => void;
  onChangeFileTypeFilter: (value: ContentFile["type"] | undefined) => void;
  onChangeTagFilter: (value: string | undefined) => void;
  filtersEnabled: boolean;
  onChangeRedditSubmissionFilter: (
    filter: RedditSubmissionFilter | undefined,
  ) => void;
  clearAllFilters: () => void;
}

function FilterToolbar(props: FilterToolbarProps) {
  const isDesktop = useIsDesktop();
  const { pushModal } = useActionModal();

  const [tagQuery, setTagQuery] = React.useState("");

  return (
    <HStack flex={1} justify="space-between" mb={6} mx={6} spacing={6}>
      <Stack direction={isDesktop ? "row" : "column"} flex={1} spacing={3}>
        <SearchableSingleSelectFilterButton
          getOptions={(query) => {
            if (query.trim() === "") {
              return props.allTags
                .slice(0, 5)
                .map((tag) => ({ label: tag, value: tag }));
            }
            const resolvedQuery = query.toLowerCase().trim();
            return props.allTags
              .filter((value) => value.startsWith(resolvedQuery))
              .slice(0, 10)
              .map((tag) => ({ label: tag, value: tag }));
          }}
          onSelect={(option) => props.onChangeTagFilter(option?.value)}
          query={tagQuery}
          selectedOption={
            props.tagFilter === undefined
              ? undefined
              : { label: props.tagFilter, value: props.tagFilter }
          }
          setQuery={setTagQuery}
          size={isDesktop ? "md" : "sm"}
          unselectedLabel="Tag"
        />
        <SingleSelectFilterButton
          onSelect={(option) =>
            props.onChangeFileTypeFilter(option?.value as ContentFile["type"])
          }
          options={typeOptions}
          selectedOption={typeOptions.find(
            (option) => option.value === props.fileTypeFilter,
          )}
          size={isDesktop ? "md" : "sm"}
          unselectedLabel="File type"
        />
        <SingleSelectFilterButton
          onSelect={(option) =>
            props.onChangeContentClassificationFilter(
              option?.value as ContentClassification,
            )
          }
          options={contentClassifications}
          selectedOption={contentClassifications.find(
            (option) => option.value === props.contentClassificationFilter,
          )}
          size={isDesktop ? "md" : "sm"}
          unselectedLabel="Content classification"
        />
        <ProxyActionFilterButton
          onClear={() => {
            props.onChangeRedditSubmissionFilter(undefined);
          }}
          onClick={() =>
            pushModal(SubmissionStatusSelectModal, {
              initialFilter: props.redditSubmissionFilter,
              onApply: (filter) => {
                props.onChangeRedditSubmissionFilter(filter);
              },
            })
          }
          selectedOption={
            props.redditSubmissionFilter === undefined
              ? undefined
              : {
                  label: `${
                    props.redditSubmissionFilter.used ? "Used" : "Not used"
                  }${
                    props.redditSubmissionFilter.subreddit === null
                      ? ""
                      : ` in r/${props.redditSubmissionFilter.subreddit}`
                  }`,
                  value: `${props.redditSubmissionFilter.used}-${props.redditSubmissionFilter.subreddit}`,
                }
          }
          size={isDesktop ? "md" : "sm"}
          unselectedLabel="Submission status"
        />
        {props.filtersEnabled && (
          <Button
            onClick={props.clearAllFilters}
            size={isDesktop ? "md" : "sm"}
            variant="ghost"
          >
            Clear all
          </Button>
        )}
      </Stack>
    </HStack>
  );
}

export function SmallSortFilter(props: Props) {
  const [tagQuery, setTagQuery] = React.useState("");

  return (
    <HStack align="top" flex={1} justify="space-between" mb={6} spacing={6}>
      <Stack direction="row" flex={1} rowGap="10px" spacing={3} wrap="wrap">
        <SearchableSingleSelectFilterButton
          getOptions={(query) => {
            if (query.trim() === "") {
              return props.allTags
                .slice(0, 5)
                .map((tag) => ({ label: tag, value: tag }));
            }
            const resolvedQuery = query.toLowerCase().trim();
            return props.allTags
              .filter((value) => value.startsWith(resolvedQuery))
              .slice(0, 10)
              .map((tag) => ({ label: tag, value: tag }));
          }}
          onSelect={(option) => props.onChangeTagFilter(option?.value)}
          query={tagQuery}
          selectedOption={
            props.tagFilter === undefined
              ? undefined
              : { label: props.tagFilter, value: props.tagFilter }
          }
          setQuery={setTagQuery}
          size="sm"
          unselectedLabel="Tag"
        />
        <SingleSelectFilterButton
          onSelect={(option) =>
            props.onChangeFileTypeFilter(option?.value as ContentFile["type"])
          }
          options={typeOptions}
          selectedOption={typeOptions.find(
            (option) => option.value === props.fileTypeFilter,
          )}
          size="sm"
          unselectedLabel="File type"
        />
        <SingleSelectFilterButton
          onSelect={(option) =>
            props.onChangeContentClassificationFilter(
              option?.value as ContentClassification,
            )
          }
          options={contentClassifications}
          selectedOption={contentClassifications.find(
            (option) => option.value === props.contentClassificationFilter,
          )}
          size="sm"
          unselectedLabel="Content classification"
        />
        {props.filtersEnabled && (
          <Button onClick={props.clearAllFilters} size="sm" variant="ghost">
            Clear all
          </Button>
        )}
      </Stack>
      <Stack>
        <SortMenu
          noLabel
          onChangeSortBy={props.onChangeSortBy}
          onChangeSortOrder={props.onChangeSortOrder}
          placement="bottom-end"
          size="sm"
          sortByValue={props.sortBy}
          sortOrderValue={props.sortOrder}
          disablePortal={props.disableSortMenuPortal}
        />
      </Stack>
    </HStack>
  );
}
