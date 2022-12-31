import { Button, HStack } from "@chakra-ui/react";
import React from "react";
import { MultiSelectOption } from "../../components/MultiSelectPopover";
import { PostRow } from "../../model/posts";
import { DateRange, getWithinOffsetDateRange } from "../../utilities/date";
import { MultiSelectDropdown } from "../../components/MultiSelectDropdown";

interface Props {
  rows?: PostRow[];
  selectedAccount: string | undefined;
  updateSelectedAccount: (s: string | undefined) => void;
  selectedSubreddit: string | undefined;
  onSubredditChange: (s: string | undefined) => void;
  resetTable: () => void;
  onDateRangeChange: (range: DateRange | undefined) => void;
  onClickRefresh: () => void;
  showDateRange: boolean;
  usePastDates: boolean;
}

export function FilterToolbar(props: Props) {
  const [selectedSubreddits, setSelectedSubreddits] = React.useState<string[]>(
    []
  );

  const [allSeenSubreddits] = React.useState<Set<string>>(new Set());
  props.rows?.forEach((value) =>
    allSeenSubreddits.add(value.contents.subreddit)
  );

  const availableSubreddits = Array.from(allSeenSubreddits).sort();
  const options: MultiSelectOption[] = availableSubreddits.map((sr) => {
    return {
      displayName: sr,
      value: sr.toLowerCase(),
    };
  });

  return (
    <HStack
      width={"100%"}
      // justifyContent={"space-between"}
      // alignItems={"flex-end"}
      spacing={6}
      borderTop={"1px"}
      borderColor={"chakra-border-color"}
      justify="space-between"
    >
      {/* <Stack width={"100%"}>
        <Text fontWeight="medium">Reddit Account</Text>
        <RedditAccountSelect
          onChangeCallback={(value) => {
            if (value) {
              props.updateSelectedAccount(value);
            } else {
              props.updateSelectedAccount(undefined);
            }
            props.resetTable();
          }}
          value={props.selectedAccount}
          showAddNewAccount={true}
          selectProps={{
            rounded: "base",
            size: "md",
            placeholder: "All accounts",
            backgroundColor: "bg-surface",
          }}
        />
      </Stack> */}
      <HStack spacing={0} flex={1}>
        <MultiSelectDropdown
          flex={1}
          title="Reddit Account"
          options={[]}
          selectedOptions={[]}
          onOptionsChange={() => {}}
        />
        <MultiSelectDropdown
          flex={1}
          title="Subreddit"
          options={options}
          selectedOptions={selectedSubreddits}
          onOptionsChange={(newSelectedSubreddits) =>
            setSelectedSubreddits(newSelectedSubreddits)
          }
        />
        <MultiSelectDropdown
          flex={1}
          title="Post Types"
          options={[]}
          selectedOptions={[]}
          onOptionsChange={() => {}}
        />
      </HStack>
      {/* <Stack width={"100%"}>
        <Text fontWeight="medium">Subreddit</Text>
        <Select
          rounded="base"
          size="md"
          placeholder="All subreddits"
          backgroundColor="bg-surface"
          value={props.selectedSubreddit}
          onChange={(e) =>
            props.onSubredditChange(
              e.target.value === "" ? undefined : e.target.value
            )
          }
        >
          {availableSubreddits.map((subreddit) => (
            <option
              key={subreddit}
              value={subreddit}
            >{`r/${subreddit}`}</option>
          ))}
        </Select>
      </Stack> */}
      {/* {props.showDateRange && (
        <Stack width={"100%"}>
          <Text fontWeight="medium">Date Range</Text>
          <Select
            rounded="base"
            size="md"
            placeholder="All posts"
            backgroundColor="bg-surface"
            onChange={(event) => {
              const newValue = event.target.value;
              let range: DateRange | undefined = undefined;
              if (newValue === "next24h") {
                range = getWithinOffsetDateRange(DateTime.utc(), 1);
              } else if (newValue === "next7d") {
                range = getWithinOffsetDateRange(DateTime.utc(), 7);
              } else if (newValue === "next30d") {
                range = getWithinOffsetDateRange(DateTime.utc(), 30);
              } else if (newValue === "last24h") {
                range = getWithinOffsetDateRange(DateTime.utc(), -1);
              } else if (newValue === "last7d") {
                range = getWithinOffsetDateRange(DateTime.utc(), -7);
              } else if (newValue === "last30d") {
                range = getWithinOffsetDateRange(DateTime.utc(), -30);
              }
              props.onDateRangeChange(range);
            }}
          >
            {!props.usePastDates && (
              <>
                <option value="next24h">Today</option>
                <option value="next7d">Next 7 days</option>
                <option value="next30d">Next 30 days</option>
              </>
            )}
            {props.usePastDates && (
              <>
                <option value="last24h">Past day</option>
                <option value="last7d">Last 7 days</option>
                <option value="last30d">Last 30 days</option>
              </>
            )}
          </Select>
        </Stack>
      )} */}
      <HStack pr="6">
        {/* <IconButton
          aria-label="Refresh"
          icon={<FiRefreshCw fontSize="1.25rem" />}
          onClick={() => props.onClickRefresh()}
          isLoading={props.rows === undefined}
        ></IconButton> */}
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
