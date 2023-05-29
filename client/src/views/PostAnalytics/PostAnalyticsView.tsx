import {
  Button,
  Container,
  Heading,
  HStack,
  Stack,
  Text,
} from "@chakra-ui/react";
import React from "react";
import { FaReddit, FaUser } from "react-icons/fa";
import { AllPostAnalytics, getAllPostAnalytics } from "../../api/analytics";
import { Card } from "../../components/Card";
import DateRangePickerButton from "../../components/DateRangePickerButton";
import { RadioPopover } from "../../components/filter/popover/RadioPopover";
import {
  useApplicationContext,
  useDatePreferences,
} from "../../context/UserInfoContext";
import {
  DateRange,
  getOffsetDateRangeFromToday,
  getSimpleDateFromString,
  makeIsoStringDateRange,
} from "../../utilities/date";
import { setPageTitle } from "../../utils";
import { LoadingView } from "../LoadingView";
import { EnagagementChart } from "./components/EngagementChart";
import { StatsSummaryStack } from "./components/StatsSummaryStack";
import { DateRangePresetSelectionButtons } from "../../components/DateRangePresetSelectionButtons";
import { SearchableSingleSelectFilterButton } from "../../components/filter/button/SearchableSingleSelectFilterButton";
import { autocompleteSubreddits } from "../../api/subreddits";

export function PostAnalyticsView() {
  const { timezone } = useDatePreferences();
  const { context } = useApplicationContext();

  const [allAnalytics, setAllAnalytics] = React.useState<
    AllPostAnalytics | "error" | undefined
  >();

  const [accountFilters, setAccountFilters] = React.useState<
    string[] | undefined
  >();

  const [defaultSubredditFilters, setDefaultSubredditFilters] = React.useState<
    string[] | undefined
  >();

  const [dateRange, setDateRange] = React.useState<DateRange>(
    getOffsetDateRangeFromToday(-6, timezone)
  );

  async function loadAnalytics() {
    const [success, response] = await getAllPostAnalytics({
      range: {
        startDate: dateRange.start,
        endDate: dateRange.end,
      },
      accounts: selectedAccount !== undefined ? [selectedAccount] : undefined,
      subreddits:
        selectedSubreddit !== undefined ? [selectedSubreddit] : undefined,
    });
    if (success) {
      setAllAnalytics(response.analytics);
      setAccountFilters([
        ...new Set(
          response.filters.account.concat(
            context.reddit.accounts.map((account) => account.username)
          )
        ),
      ]);
      setDefaultSubredditFilters(response.filters.subreddit);
    } else {
      setAllAnalytics("error");
      setAccountFilters([]);
      setDefaultSubredditFilters([]);
    }
  }

  async function loadSubredditAutocompletions(query: string) {
    const [success, response] = await autocompleteSubreddits(
      query,
      "completed"
    );

    if (success) {
      return response.subreddit;
    } else {
      return [];
    }
  }

  const [selectedAccount, setSelectedAccount] = React.useState<
    string | undefined
  >();

  const [selectedSubreddit, setSelectedSubreddit] = React.useState<
    string | undefined
  >();

  React.useEffect(() => {
    loadAnalytics();
  }, [dateRange, selectedAccount, selectedSubreddit]);

  React.useEffect(() => {
    setPageTitle("Post Analytics");
  }, []);

  if (!allAnalytics || !accountFilters || !defaultSubredditFilters) {
    return <LoadingView />;
  }

  if (allAnalytics === "error") {
    return (
      <Container p="6" maxWidth={"8xl"}>
        <Text fontWeight={"semibold"} color="red.500">
          Failed to load analytics. Please try again later.
        </Text>
      </Container>
    );
  }

  return (
    <Container p="6" maxWidth={"8xl"}>
      <Stack spacing={8}>
        <HStack justify={"space-between"}>
          <DateRangePickerButton
            fromDate={getSimpleDateFromString(dateRange.start)}
            toDate={getSimpleDateFromString(dateRange.end)}
            mode="past"
            size={"md"}
            maxDays={90}
            onRangeChanged={(range) => {
              setDateRange(
                makeIsoStringDateRange(range.from, range.to, timezone)
              );
            }}
            footer={(closeDateOverlay) => (
              <DateRangePresetSelectionButtons
                dateRange={dateRange}
                buttonSize={{ base: "xs", lg: "sm" }}
                onSelect={(newRange) => {
                  setDateRange(newRange);
                  closeDateOverlay();
                }}
              />
            )}
          />
          <HStack>
            {accountFilters.length > 1 && (
              <RadioPopover
                title="Reddit Account"
                options={
                  accountFilters == undefined
                    ? []
                    : accountFilters.map((filter) => {
                        return { label: filter, value: filter };
                      })
                }
                defaultOptionTitle="All Accounts"
                selectedOption={selectedAccount}
                onOptionChange={(option) => {
                  setSelectedAccount(option?.value);
                }}
                closeOnSelect={true}
                matchWidth={false}
              >
                <Button
                  backgroundColor={"transparent"}
                  onClick={() => {}}
                  leftIcon={<FaUser />}
                  borderColor={"chakra-border-color"}
                  borderWidth="1px"
                  size={"md"}
                >
                  {selectedAccount === undefined
                    ? "All Accounts"
                    : selectedAccount}
                </Button>
              </RadioPopover>
            )}
            <SearchableSingleSelectFilterButton
              unselectedLabel="All Subreddits"
              selectedOption={
                selectedSubreddit === undefined
                  ? undefined
                  : {
                      label: selectedSubreddit,
                      value: selectedSubreddit,
                    }
              }
              onSelect={(option) => setSelectedSubreddit(option?.value)}
              getOptions={async (query) => {
                if (query.trim() === "") {
                  return defaultSubredditFilters.slice(0, 5).map((tag) => {
                    return { label: tag, value: tag };
                  });
                }
                const resolvedQuery = query.toLowerCase().trim();
                const autocompleteSubredditFilters =
                  await loadSubredditAutocompletions(resolvedQuery);
                return autocompleteSubredditFilters.map((tag) => {
                  return { label: tag, value: tag };
                });
              }}
            />
          </HStack>
        </HStack>
        <StatsSummaryStack summary={allAnalytics.summary} />
        <Stack spacing={6}>
          <Heading size={"xs"}>Posts &amp; Engagement</Heading>
          <Card>
            <EnagagementChart
              dailyData={allAnalytics.time.data}
              dateRange={dateRange}
              timezone={timezone}
            />
          </Card>
        </Stack>
      </Stack>
    </Container>
  );
}
