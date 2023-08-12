import {
  Button,
  Collapse,
  Container,
  Heading,
  HStack,
  Stack,
  Text,
} from "@chakra-ui/react";
import React from "react";
import { FaFilter, FaUser } from "react-icons/fa";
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
import { SubredditSearchableSingleSelectFilterButton } from "../../components/subreddit/SubredditSearchableSingleSelectFilterButton";
import { useIsDesktop } from "../../hooks/desktop";
import { ToggleButton } from "../../components/ToggleButton";
import { ChevronDownIcon } from "@chakra-ui/icons";
import { SingleSelectFilterButton } from "../../components/filter/button/SingleSelectFilterButton";

export function PostAnalyticsView() {
  const { timezone } = useDatePreferences();
  const { context } = useApplicationContext();
  const isDesktop = useIsDesktop();

  const [allAnalytics, setAllAnalytics] = React.useState<
    AllPostAnalytics | "error" | undefined
  >();

  const [accountFilters, setAccountFilters] = React.useState<
    string[] | undefined
  >();

  const [dateRange, setDateRange] = React.useState<DateRange>(
    getOffsetDateRangeFromToday(-6, timezone),
  );

  const [filterToolbarOpen, setFilterToolbarOpen] = React.useState(false);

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
            context.reddit.accounts.map((account) => account.username),
          ),
        ),
      ]);
    } else {
      setAllAnalytics("error");
      setAccountFilters([]);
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

  if (!allAnalytics || !accountFilters) {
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

  const filterButtons = (
    <>
      {accountFilters.length > 1 && (
        <SingleSelectFilterButton
          size={isDesktop ? "md" : "sm"}
          unselectedLabel="All Accounts"
          options={
            accountFilters == undefined
              ? []
              : accountFilters.map((filter) => {
                  return { label: filter, value: filter };
                })
          }
          selectedOption={
            selectedAccount === undefined
              ? undefined
              : { label: selectedAccount, value: selectedAccount }
          }
          onSelect={(option) => {
            setSelectedAccount(option?.value);
            if (option !== undefined) {
              setFilterToolbarOpen(true);
            }
          }}
        />
        // <RadioPopover
        //   options={
        // accountFilters == undefined
        //   ? []
        //   : accountFilters.map((filter) => {
        //       return { label: filter, value: filter };
        //     })
        //   }
        //   defaultOptionTitle="All Accounts"
        //   selectedOption={selectedAccount}
        //   onOptionChange={(option) => {
        //     setSelectedAccount(option?.value);
        //     if (option !== undefined) {
        //       setFilterToolbarOpen(true);
        //     }
        //   }}
        //   closeOnSelect={true}
        //   matchWidth={false}
        //   size={isDesktop ? "md" : "sm"}
        // >
        //   <Button
        //     backgroundColor={"transparent"}
        //     onClick={() => {}}
        //     rightIcon={<ChevronDownIcon />}
        //     borderColor={"chakra-border-color"}
        //     borderWidth="1px"
        //     size={isDesktop ? "md" : "sm"}
        //   >
        //     {selectedAccount === undefined ? "All Accounts" : selectedAccount}
        //   </Button>
        // </RadioPopover>
      )}
      <SubredditSearchableSingleSelectFilterButton
        label="All Subreddits"
        lifecycleStatus="completed"
        selectedSubreddit={selectedSubreddit}
        setSelectedSubreddit={(subreddit) => {
          setSelectedSubreddit(subreddit);
          if (subreddit !== undefined) {
            setFilterToolbarOpen(true);
          }
        }}
        size={isDesktop ? "md" : "sm"}
      />
    </>
  );

  return (
    <Container p="6" maxWidth={"8xl"}>
      <Heading size={isDesktop ? "sm" : "xs"}>Post Analytics</Heading>
      <Stack spacing={8}>
        <HStack justify={"space-between"}>
          <DateRangePickerButton
            fromDate={getSimpleDateFromString(dateRange.start)}
            toDate={getSimpleDateFromString(dateRange.end)}
            mode="past"
            size={isDesktop ? "md" : "sm"}
            maxDays={90}
            onRangeChanged={(range) => {
              setDateRange(
                makeIsoStringDateRange(range.from, range.to, timezone),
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
            {isDesktop && filterButtons}
            {!isDesktop && (
              <ToggleButton
                size={isDesktop ? "md" : "sm"}
                initialState={filterToolbarOpen}
                icon={<FaFilter />}
                onOn={() => setFilterToolbarOpen(true)}
                onOff={() => setFilterToolbarOpen(false)}
                aria-label="Filters"
              />
            )}
          </HStack>
        </HStack>
        {!isDesktop && (
          <Collapse in={filterToolbarOpen} animateOpacity>
            <Stack>{filterButtons}</Stack>
          </Collapse>
        )}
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
