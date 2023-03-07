import {
  Button,
  Container,
  Heading,
  HStack,
  Stack,
  Stat,
  StatLabel,
  StatNumber,
  useColorMode,
} from "@chakra-ui/react";
import { ApexOptions } from "apexcharts";
import React from "react";
import ReactApexChart from "react-apexcharts";
import { FaReddit, FaUser } from "react-icons/fa";
import {
  AllPostAnalytics,
  BaseAnalytics,
  getAllPostAnalytics,
} from "../../api/analytics";
import { Card } from "../../components/Card";
import DateRangePickerButton from "../../components/DateRangePickerButton";
import RPTable, { Column } from "../../components/RPTable";
import { useDatePreferences } from "../../context/UserInfoContext";
import {
  DateRange,
  getOffsetDateRangeFromToday,
  getSimpleDateFromString,
  getSimpleDatesInRange,
  getWeekDateRangeFromStartDate,
  makeIsoStringDateRange,
} from "../../utilities/date";
import { setPageTitle } from "../../utils";
import { LoadingView } from "../LoadingView";

interface TopPostData {
  id: string;
  title: string;
  account: string;
  posted_date: string;
  points: number;
  comment_count: number;
}

const data: TopPostData[] = [
  {
    id: "1",
    title: "",
    account: "",
    posted_date: "",
    points: 100,
    comment_count: 100,
  },
];

const cols: Column<TopPostData>[] = [
  {
    header: "Post",
    accessor: "points",
  },
];

type DatePresets =
  | "last-7-days"
  | "last-30-days"
  | "last-90-days"
  | "last-6-months"
  | "last-12-months";

export function PostAnalyticsView() {
  const { timezone } = useDatePreferences();

  const [allAnalytics, setAllAnalytics] = React.useState<
    AllPostAnalytics | undefined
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
    });
    if (success) {
      setAllAnalytics(response.analytics);
    }
  }

  React.useEffect(() => {
    loadAnalytics();
  }, [dateRange]);

  React.useEffect(() => {
    setPageTitle("Post Analytics");
  }, []);

  const buttonSize = { base: "xs", lg: "sm" };

  if (!allAnalytics) {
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
            <Button
              backgroundColor={"transparent"}
              onClick={() => {}}
              leftIcon={<FaUser />}
              borderColor={"chakra-border-color"}
              borderWidth="1px"
            >
              All Accounts
            </Button>
            <Button
              backgroundColor={"transparent"}
              onClick={() => {}}
              leftIcon={<FaReddit />}
              borderColor={"chakra-border-color"}
              borderWidth="1px"
            >
              All Subreddits
            </Button>
          </HStack>
        </HStack>
        <StatsSummaryStack />
        <Stack spacing={6}>
          <Heading size={"sm"}>Engagement Over Time</Heading>
          <Card>
            <EngagementOverTimeChart
              dailyData={allAnalytics.time.data}
              dateRange={dateRange}
              timezone={timezone}
            />
          </Card>
        </Stack>
        <Stack spacing={6}>
          <Heading size={"sm"}>Top Posts</Heading>
          <RPTable rows={data} columns={cols} keyGetter={(row) => row.id} />
        </Stack>
      </Stack>
    </Container>
  );
}

function StatsSummaryStack() {
  return (
    <HStack spacing={6}>
      <Card flex="1 1 0%">
        <Stat>
          <StatLabel>Posts Scheduled</StatLabel>
          <StatNumber>190</StatNumber>
        </Stat>
      </Card>
      <Card flex="1 1 0%">
        <Stat>
          <StatLabel>Total Score</StatLabel>
          <StatNumber>2000</StatNumber>
        </Stat>
      </Card>
      <Card flex="1 1 0%">
        <Stat>
          <StatLabel>Average Score/Post</StatLabel>
          <StatNumber>10</StatNumber>
        </Stat>
      </Card>
      <Card flex="1 1 0%">
        <Stat>
          <StatLabel>Comments Received</StatLabel>
          <StatNumber>178</StatNumber>
        </Stat>
      </Card>
      <Card flex="1 1 0%">
        <Stat>
          <StatLabel>Average Comments/Post</StatLabel>
          <StatNumber>3</StatNumber>
        </Stat>
      </Card>
    </HStack>
  );
}

interface EngagementOverTimeProps {
  dateRange: DateRange;
  timezone: string | undefined;
  dailyData: Record<string, BaseAnalytics>;
}

function EngagementOverTimeChart(props: EngagementOverTimeProps) {
  const { colorMode, toggleColorMode } = useColorMode();
  const { dateRange, timezone, dailyData } = props;

  const seriesData = buildDailySeries(dateRange, dailyData, timezone);
  console.log(seriesData);

  const theme: ApexTheme = {
    mode: colorMode === "dark" ? "dark" : "light",
  };

  const series = [
    {
      name: "Comments",
      data: seriesData.comments,
      type: "line",
    },
    {
      name: "Scores",
      data: seriesData.scores,
      type: "line",
    },
    {
      name: "Post Volume",
      data: seriesData.posts,
      type: "column",
    },
  ];

  const options: ApexOptions = {
    chart: {
      type: "line",
      toolbar: {
        show: false,
      },
      background: "rgba(0, 0, 0, 0.0)",
    },
    dataLabels: {
      enabled: false,
    },
    stroke: {
      curve: "straight",
    },
    grid: {
      row: {
        colors: ["#f3f3f3", "transparent"], // takes an array which will be repeated on columns
        opacity: 0.5,
      },
    },
    markers: {
      size: 5,
      hover: {
        size: 6,
      },
    },
    theme,
    xaxis: {
      categories: seriesData.labels,
    },
    yaxis: [
      {
        opposite: true,
        title: {
          text: "Posts Scheduled",
        },
      },
      {},
    ],
  };

  return (
    <ReactApexChart
      options={options}
      series={series}
      type="line"
      height={400}
    />
  );
}

function buildDailySeries(
  dateRange: DateRange,
  data: Record<string, BaseAnalytics>,
  timezone: string | undefined
) {
  const dates = getSimpleDatesInRange(dateRange, timezone);

  const comments = dates.map((dateLabel) => data[dateLabel]?.comments ?? 0);
  const scores = dates.map((dateLabel) => data[dateLabel]?.score ?? 0);
  const posts = dates.map((dateLabel) => data[dateLabel]?.posts ?? 0);

  return {
    labels: dates,
    comments,
    scores,
    posts,
  };
}

function getLast7Days(timezone: string | undefined) {
  return getWeekDateRangeFromStartDate(timezone, -6);
}
