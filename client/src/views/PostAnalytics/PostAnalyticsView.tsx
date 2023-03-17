import { Button, Container, Heading, HStack, Stack } from "@chakra-ui/react";
import React from "react";
import { FaReddit, FaUser } from "react-icons/fa";
import { AllPostAnalytics, getAllPostAnalytics } from "../../api/analytics";
import { Card } from "../../components/Card";
import DateRangePickerButton from "../../components/DateRangePickerButton";
import { RadioPopover } from "../../components/RadioPopover";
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

type DatePresets =
  | "last-7-days"
  | "last-30-days"
  | "last-90-days"
  | "last-6-months"
  | "last-12-months";

export function PostAnalyticsView() {
  const { timezone } = useDatePreferences();
  const { context } = useApplicationContext();

  const onlyOneConnectedAccount = context.reddit.accounts.length < 2;

  const [allAnalytics, setAllAnalytics] = React.useState<
    AllPostAnalytics | undefined
  >();

  const [accountFilters, setAccountFilters] = React.useState<
    string[] | undefined
  >();

  const [selectedRangePreset, setSelectedRangePreset] = React.useState<
    DatePresets | undefined
  >("last-7-days");

  const [dateRange, _setDateRange] = React.useState<DateRange>(
    getOffsetDateRangeFromToday(-6, timezone)
  );

  function setDateRange(dateRange: DateRange, preset?: DatePresets) {
    _setDateRange(dateRange);
    setSelectedRangePreset(preset);
  }

  async function loadAnalytics() {
    const [success, response] = await getAllPostAnalytics({
      range: {
        startDate: dateRange.start,
        endDate: dateRange.end,
      },
      accounts: selectedAccount !== undefined ? [selectedAccount] : undefined,
    });
    if (success) {
      setAllAnalytics(response.analytics);
      setAccountFilters(response.filters.account);
    }
  }

  const [selectedAccount, setSelectedAccount] = React.useState<
    string | undefined
  >();

  React.useEffect(() => {
    loadAnalytics();
  }, [dateRange, selectedAccount]);

  React.useEffect(() => {
    setPageTitle("Post Analytics");
  }, []);

  const buttonSize = { base: "xs", lg: "sm" };

  if (!allAnalytics || !accountFilters) {
    return <LoadingView />;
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
              <HStack>
                <Button
                  colorScheme={
                    selectedRangePreset === "last-7-days" ? "blue" : "gray"
                  }
                  size={buttonSize}
                  onClick={() => {
                    setDateRange(
                      getOffsetDateRangeFromToday(-6, timezone),
                      "last-7-days"
                    );
                    closeDateOverlay();
                  }}
                >
                  Last 7 days
                </Button>
                <Button
                  colorScheme={
                    selectedRangePreset === "last-30-days" ? "blue" : "gray"
                  }
                  size={buttonSize}
                  onClick={() => {
                    setDateRange(
                      getOffsetDateRangeFromToday(-29, timezone),
                      "last-30-days"
                    );
                    closeDateOverlay();
                  }}
                >
                  Last 30 days
                </Button>
                <Button
                  colorScheme={
                    selectedRangePreset === "last-90-days" ? "blue" : "gray"
                  }
                  size={buttonSize}
                  onClick={() => {
                    setDateRange(
                      getOffsetDateRangeFromToday(-89, timezone),
                      "last-90-days"
                    );
                    closeDateOverlay();
                  }}
                >
                  Last 90 days
                </Button>
                {/* <Button colorScheme={selectedRangePreset === "last-6-months" ? "blue" : "gray"} size={buttonSize} onClick={() => {
                setDateRange(getOffsetDateRangeFromToday(-179, timezone), "last-6-months")
              }}>Last 6 months</Button>
              <Button colorScheme={selectedRangePreset === "last-12-months" ? "blue" : "gray"} size={buttonSize} onClick={() => {
                setDateRange(getOffsetDateRangeFromToday(-364, timezone), "last-12-months")
              }}>Last 12 months</Button> */}
              </HStack>
            )}
          />
          <HStack>
            {!onlyOneConnectedAccount && (
              <RadioPopover
                title="Reddit Account"
                options={
                  accountFilters == undefined
                    ? []
                    : accountFilters.map((filter) => {
                        return { displayName: filter, value: filter };
                      })
                }
                defaultOptionTitle="All Accounts"
                selectedOption={selectedAccount}
                onOptionChange={(option) => {
                  setSelectedAccount(option);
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
            <Button
              backgroundColor={"transparent"}
              onClick={() => {}}
              leftIcon={<FaReddit />}
              borderColor={"chakra-border-color"}
              borderWidth="1px"
              size={"md"}
            >
              All Subreddits
            </Button>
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
