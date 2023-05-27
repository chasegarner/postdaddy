import { Button, HStack } from "@chakra-ui/react";
import React from "react";
import { MultiSelectOption } from "../../components/filter/popover/MultiSelectPopover";
import { PostRow } from "../../model/posts";
import { MultiSelectDropdown } from "../../components/filter/button/MultiSelectDropdown";

interface Props {
  rows?: PostRow[];
  accounts: string[];
  selectedAccounts: string[];
  updateSelectedAccounts: (s: string[]) => void;
  subreddits: string[];
  selectedSubreddits: string[];
  updateSelectedSubreddits: (s: string[]) => void;
}

export function FilterToolbar(props: Props) {
  const [allSeenSubreddits] = React.useState<Set<string>>(new Set());
  props.rows?.forEach((value) =>
    allSeenSubreddits.add(value.content.subreddit)
  );

  const availableSubreddits = Array.from(allSeenSubreddits).sort();
  const options: MultiSelectOption[] = availableSubreddits.map((sr) => {
    return {
      displayName: sr,
      value: sr.toLowerCase(),
    };
  });

  const filterFields = [props.selectedAccounts, props.selectedSubreddits];

  function areFiltersEnabled() {
    return filterFields.some((filterValues) => filterValues.length > 0);
  }

  function clearFilters() {
    props.updateSelectedAccounts([]);
    props.updateSelectedSubreddits([]);
  }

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
          title="Reddit Account"
          options={props.accounts.map((accountName) => {
            return {
              displayName: accountName,
              value: accountName,
            };
          })}
          selectedOptions={props.selectedAccounts}
          onOptionsChange={props.updateSelectedAccounts}
        />
        <MultiSelectDropdown
          flex={1}
          title="Subreddit"
          options={options}
          selectedOptions={props.selectedSubreddits}
          onOptionsChange={props.updateSelectedSubreddits}
        />
        {/* <MultiSelectDropdown
          flex={1}
          title="Post Types"
          options={[]}
          selectedOptions={[]}
          onOptionsChange={() => {}}
        /> */}
      </HStack>
      <HStack pr="6">
        <Button
          fontWeight={"semibold"}
          size={"sm"}
          colorScheme={"blue"}
          variant="link"
          isDisabled={!areFiltersEnabled()}
          onClick={clearFilters}
        >
          Clear all
        </Button>
      </HStack>
    </HStack>
  );
}
