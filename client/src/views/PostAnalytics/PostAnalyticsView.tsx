import {
  Container,
  Divider,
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
import { AllPostAnalytics, getAllPostAnalytics } from "../../api/analytics";
import { Card } from "../../components/Card";
import RPTable, { Column } from "../../components/RPTable";
import { setPageTitle } from "../../utils";
import { FilterToolbar } from "../ScheduledPosts/FilterToolbar";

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

export function PostAnalyticsView() {
  const [allAnalytics, setAllAnalytics] = React.useState<
    AllPostAnalytics | undefined
  >();

  React.useEffect(() => {
    setPageTitle("Post Analytics");
    getAllPostAnalytics({
      range: {
        startDate: "",
        endDate: "",
      },
    });
  }, []);

  return (
    <Container p="6" maxWidth={"8xl"}>
      <Stack spacing={8}>
        <FilterToolbar
          selectedAccount={undefined}
          updateSelectedAccount={() => {}}
          selectedSubreddit={undefined}
          onSubredditChange={() => {}}
          onDateRangeChange={() => {}}
          resetTable={() => {}}
          rows={undefined}
          onClickRefresh={() => {}}
          showDateRange={true}
          usePastDates={true}
          hasRows={false}
        />
        <StatsSummaryStack />
        <Stack spacing={6}>
          <Heading size={"sm"}>Engagement Over Time</Heading>
          <Card>
            <EngagementOverTimeChart />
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

function EngagementOverTimeChart() {
  const { colorMode, toggleColorMode } = useColorMode();

  const theme: ApexTheme = {
    mode: colorMode === "dark" ? "dark" : "light",
  };

  const series = [
    {
      name: "Comments",
      data: [10, 20, 15, 11, 30, 27],
      type: "line",
    },
    {
      name: "Scores",
      data: [100, 200, 20, 5, 89, 101],
      type: "line",
    },
    {
      name: "Post Volume",
      data: [2, 5, 6, 1, 10, 4],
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
    // grid: {
    //   row: {
    //     colors: ['#f3f3f3', 'transparent'], // takes an array which will be repeated on columns
    //     opacity: 0.5
    //   },
    // },
    markers: {
      size: 5,
      hover: {
        size: 6,
      },
    },
    theme,
    xaxis: {
      categories: [
        "2022-11-01",
        "2022-11-02",
        "2022-11-03",
        "2022-11-04",
        "2022-11-05",
        "2022-11-06",
      ],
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
