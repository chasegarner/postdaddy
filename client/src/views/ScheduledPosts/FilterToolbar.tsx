import { HStack, IconButton, Select, Stack, Text } from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { FiRefreshCw } from "react-icons/fi";
import { RedditAccountSelect } from "../../components/RedditSelect";
import { PostRow } from "../../model/posts";
import { DateRange, getWithinOffsetDateRange } from "../../utilities/date";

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
  hasRows?: boolean;
}

export function FilterToolbar(props: Props) {
  const [allSeenSubreddits] = React.useState<Set<string>>(new Set());
  if (props.rows) {
    for (const value of props.rows) {
      allSeenSubreddits.add(value.content.subreddit);
    }
  }

  const availableSubreddits = [...allSeenSubreddits].sort();

  return (
    <HStack alignItems="flex-end" justifyContent="space-between">
      <Stack width="100%">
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
          selectProps={{
            rounded: "base",
            size: "md",
            placeholder: "All accounts",
            backgroundColor: "bg-surface",
          }}
          showAddNewAccount
          value={props.selectedAccount}
        />
      </Stack>
      <Stack width="100%">
        <Text fontWeight="medium">Subreddit</Text>
        <Select
          backgroundColor="bg-surface"
          onChange={(e) =>
            props.onSubredditChange(
              e.target.value === "" ? undefined : e.target.value,
            )
          }
          placeholder="All subreddits"
          rounded="base"
          size="md"
          value={props.selectedSubreddit}
        >
          {availableSubreddits.map((subreddit) => (
            <option
              key={subreddit}
              value={subreddit}
            >{`r/${subreddit}`}</option>
          ))}
        </Select>
      </Stack>
      {props.showDateRange && (
        <Stack width="100%">
          <Text fontWeight="medium">Date Range</Text>
          <Select
            backgroundColor="bg-surface"
            onChange={(event) => {
              const newValue = event.target.value;
              let range: DateRange | undefined;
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
            placeholder="All posts"
            rounded="base"
            size="md"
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
      )}
      {props.hasRows !== false && (
        <HStack>
          <IconButton
            aria-label="Refresh"
            icon={<FiRefreshCw fontSize="1.25rem" />}
            isLoading={props.rows === undefined}
            onClick={() => props.onClickRefresh()}
          />
        </HStack>
      )}
    </HStack>
  );
}
