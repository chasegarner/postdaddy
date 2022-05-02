import { HStack, IconButton, Select, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FiRefreshCw } from "react-icons/fi";
import { RedditAccountSelect } from "../../components/RedditSelect";
import { Loadable } from "../../loadable";
import { PostData, PostRow } from "../../model/posts";
import {
  DateRange,
  getMonthDateRange,
  getTodayDateRange,
  getWeekDateRange,
  getWithinOffsetDateRange,
} from "../../utilities/date";

interface Props {
  rows?: PostRow[];
  selectedAccount: string | undefined;
  updateSelectedAccount: (s: string | undefined) => void;
  selectedSubreddit: string | undefined;
  onSubredditChange: (s: string | undefined) => void;
  updateContents: (contents: Loadable<PostData>) => void;
  onDateRangeChange: (range: DateRange | undefined) => void;
  onClickRefresh: () => void;
  showDateRange: boolean;
  usePastDates: boolean;
}

export function FilterToolbar(props: Props) {
  const availableSubreddits = Array.from(
    new Set(props.rows?.map((value) => value.contents.subreddit))
  ).sort();

  return (
    <HStack justifyContent={"space-between"} alignItems={"flex-end"}>
      <Stack width={"100%"}>
        <Text>Reddit Account</Text>
        <RedditAccountSelect
          onChangeCallback={(value) => {
            if (value) {
              props.updateSelectedAccount(value);
            } else {
              props.updateSelectedAccount(undefined);
            }
            props.updateContents({ loading: "uninitalized" });
          }}
          value={props.selectedAccount}
          showAddNewAccount={false}
          selectProps={{
            rounded: "base",
            size: "md",
            placeholder: "All accounts",
            backgroundColor: "bg-surface",
          }}
        />
      </Stack>
      <Stack width={"100%"}>
        <Text>Subreddit</Text>
        <Select
          rounded="base"
          size="md"
          placeholder="All subreddits"
          backgroundColor="bg-surface"
          value={props.selectedSubreddit}
          onChange={(e) => props.onSubredditChange(e.target.value)}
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
        <Stack width={"100%"}>
          <Text>Date Range</Text>
          <Select
            rounded="base"
            size="md"
            placeholder="All posts"
            backgroundColor="bg-surface"
            onChange={(event) => {
              const newValue = event.target.value;
              let range: DateRange | undefined = undefined;
              if (newValue === "next24h") {
                range = getWithinOffsetDateRange(new Date(), 1);
              } else if (newValue === "next7d") {
                range = getWithinOffsetDateRange(new Date(), 7);
              } else if (newValue === "next30d") {
                range = getWithinOffsetDateRange(new Date(), 30);
              } else if (newValue === "last24h") {
                range = getWithinOffsetDateRange(new Date(), -1);
              } else if (newValue === "last7d") {
                range = getWithinOffsetDateRange(new Date(), -7);
              } else if (newValue === "last30d") {
                range = getWithinOffsetDateRange(new Date(), -30);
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
      )}
      <HStack>
        <IconButton
          aria-label="Refresh"
          icon={<FiRefreshCw fontSize="1.25rem" />}
          onClick={() => props.onClickRefresh()}
          isLoading={props.rows === undefined}
        ></IconButton>
      </HStack>
    </HStack>
  );
}
