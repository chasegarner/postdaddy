import {
  Badge,
  Center,
  Divider,
  Flex,
  Grid,
  GridItem,
  Heading,
  IconButton,
  Link,
  Spinner,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Text,
  useColorMode,
  useInterval,
} from "@chakra-ui/react";
import { ApexOptions } from "apexcharts";
import React from "react";
import ReactApexChart from "react-apexcharts";
import { FiExternalLink } from "react-icons/fi";
import { useSearchParams } from "react-router-dom";
import {
  getSubredditData,
  GetSubredditInsightsResponse,
  HighestScoringCreatorData,
  MostConsistentCreatorData,
} from "../../api/subreddits";
import RPTable, { Column } from "../../components/RPTable";
import { useUserInfo } from "../../context/UserInfoContext";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { runSimpleGetRequest } from "../../utils";
import { TargetSelectionInput } from "./components/TargetSelectionInput";
import { BestTimesHeatmap } from "./components/BestTimesHeatmap";
import { Link as RouterLink } from "react-router-dom";
import { Paths } from "../../routes";
import { TopTitleDataWithAuthor, WordFrequency } from "../../model/insights";
import { ContentGallery } from "./components/ContentGallery";
import { WordFrequencyChart } from "./components/WordFrequencyChart";
import { generateSeries, hourLabels } from "./series";
import { TopTitlesTable } from "./components/TopTitlesTable";

function getLastView(): View {
  return (localStorage.getItem("last-subreddit-view") as View) ?? "times";
}

function setLastView(view: string) {
  localStorage.setItem("last-subreddit-view", view);
}

function getLastSubreddit() {
  return localStorage.getItem("last-analyzed-subreddit") ?? "mildlyinteresting";
}

function setLastSubreddit(name: string) {
  localStorage.setItem("last-analyzed-subreddit", name);
}

type View = "times" | "creators" | "titles" | "content" | "similar";

const tabsToViews: Record<View, number> = {
  times: 0,
  creators: 1,
  titles: 2,
  content: 3,
  similar: 4,
};

export function SubredditInsightsView() {
  const userInfo = useUserInfo();
  const settings = userInfo.state.userInfo.settings;

  const [searchParams, setSearchParams] = useSearchParams();
  const [subredditName, setSubredditName] = React.useState(getLastSubreddit());
  const [view, setView] = React.useState<View>(getLastView());

  React.useEffect(() => {
    if (searchParams.get("name") === null) {
      searchParams.set("name", getLastSubreddit());
      setSearchParams(searchParams);
    }

    if (searchParams.get("view") === null) {
      searchParams.set("view", getLastView());
      setSearchParams(searchParams);
    }

    setSubredditName(searchParams.get("name")!);
    setView(searchParams.get("view")! as View);
  }, [searchParams]);

  React.useEffect(() => {
    setFormSubredditValue(subredditName);
    setSubredditStatisticsResponse(undefined);
    loadHeatmapData();
  }, [subredditName]);

  React.useEffect(() => {
    setLastView(view ?? "times");
  }, [view]);

  const currentSubreddit = searchParams.get("name") ?? getLastSubreddit();
  const currentView = searchParams.get("view") ?? "times";
  const tabIndex = (tabsToViews as any)[currentView] ?? 0;

  function handleTabChange(index: number) {
    if (index === 0) {
      searchParams.set("view", "times");
    } else if (index === 1) {
      searchParams.set("view", "creators");
    } else if (index === 2) {
      searchParams.set("view", "titles");
    } else if (index == 3) {
      searchParams.set("view", "content");
    } else if (index == 4) {
      searchParams.set("view", "similar");
    }
    setSearchParams(searchParams);
  }

  const [formSubredditValue, setFormSubredditValue] =
    React.useState(currentSubreddit);
  const [subredditStatisticsResponse, setSubredditStatisticsResponse] =
    React.useState<GetSubredditInsightsResponse | undefined>();

  async function loadHeatmapData() {
    const subredditToLoad = searchParams.get("name");
    if (!subredditToLoad) {
      return;
    }
    const [success, response] = await getSubredditData(subredditToLoad);
    if (success) {
      setSubredditStatisticsResponse(response);
      if (response.status === "ready") {
        setLastSubreddit(currentSubreddit);
      }
    }
  }

  if (!settings) {
    return (
      <Center>
        <Spinner size={"xl"} />
      </Center>
    );
  }

  let charts: React.ReactElement | null;
  let topCreators: React.ReactElement | null;
  let titleAnalysis: React.ReactElement | null;
  let contentInspiration: React.ReactElement | null;

  if (
    subredditStatisticsResponse !== undefined &&
    subredditStatisticsResponse.status === "ready"
  ) {
    const series = generateSeries(
      subredditStatisticsResponse.time.data,
      settings.timezone,
      settings.use_24_hour_time
    );
    charts = (
      <>
        <Heading fontWeight={"medium"} fontSize={"2xl"}>
          Best time to post on r/{currentSubreddit} by day and hour:
        </Heading>
        <BestTimesHeatmap series={series.heatmapSeries} />
        <BestDaysPieChart
          series={series.dailyPieSeries}
          subredditName={currentSubreddit}
        />
        <BestHoursColumnChart
          subredditName={currentSubreddit}
          series={series.hourlyColumnSeries}
        />
      </>
    );
    topCreators = (
      <Grid templateColumns={"1fr 1fr"} rowGap={"1"} columnGap={"5"}>
        <GridItem>
          <Heading fontWeight={"medium"} fontSize={"2xl"}>
            Top creators on r/{currentSubreddit}:
          </Heading>
        </GridItem>
        <GridItem>
          <Heading fontWeight={"medium"} fontSize={"2xl"}>
            Most frequent creators on r/{currentSubreddit}:
          </Heading>
        </GridItem>
        <GridItem>
          <TopContentCreators
            rows={subredditStatisticsResponse.creator.highest_scoring}
          />
        </GridItem>
        <GridItem>
          <ConsistentContentCreators
            rows={subredditStatisticsResponse.creator.most_consistent}
          />
        </GridItem>
      </Grid>
    );
    titleAnalysis = (
      <>
        <Heading fontWeight={"medium"} fontSize={"2xl"}>
          Most successful words on r/{subredditName}:
        </Heading>
        <WordFrequencyChart
          data={subredditStatisticsResponse.title.words}
          total={subredditStatisticsResponse.title.total}
        />
        <Heading fontWeight={"medium"} fontSize={"2xl"}>
          Top titles on r/{subredditName}:
        </Heading>
        <TopTitlesTable
          variant="subreddit"
          data={subredditStatisticsResponse.title.top}
        />
      </>
    );
    contentInspiration = (
      <>
        <ContentGallery data={subredditStatisticsResponse.title.top} />
      </>
    );
  } else {
    charts = null;
    topCreators = null;
    titleAnalysis = null;
    contentInspiration = null;
  }

  const subredditIsInvalid =
    subredditStatisticsResponse !== undefined &&
    subredditStatisticsResponse.status === "failed";

  return (
    <Flex direction="column" align="stretch" px={10} pb={2}>
      <HeadingGroup
        title="Subreddit Insights"
        description="Discover the best times to post for the highest possible engagement."
      />
      <Divider mt={4} mb={6}></Divider>
      <TargetSelectionInput
        targetName="Subreddit"
        value={formSubredditValue}
        onChange={(newValue) => setFormSubredditValue(newValue)}
        onSubmit={(newValue) => {
          searchParams.set("name", newValue);
          setSearchParams(searchParams);
        }}
        isInvalid={subredditIsInvalid}
        isLoading={
          subredditStatisticsResponse === undefined ||
          subredditStatisticsResponse.status === "pending"
        }
        errorMessage={
          subredditIsInvalid ? subredditStatisticsResponse.reason : undefined
        }
        inputDisplayPrefix={"r/"}
      />
      {(subredditStatisticsResponse === undefined ||
        subredditStatisticsResponse.status === "pending") && (
        <Loader reload={loadHeatmapData} />
      )}
      <Tabs
        isFitted
        size={"lg"}
        index={tabIndex}
        onChange={handleTabChange}
        isManual
      >
        <TabList>
          <Tab>When to Post</Tab>
          <Tab>Top Creators</Tab>
          <Tab>Title Analysis</Tab>
          <Tab>Content Inspiration</Tab>
          <Tab>Similar Subreddits</Tab>
        </TabList>

        <TabPanels>
          <TabPanel>{charts}</TabPanel>
          <TabPanel>{topCreators}</TabPanel>
          <TabPanel>{titleAnalysis}</TabPanel>
          <TabPanel>{contentInspiration}</TabPanel>
        </TabPanels>
      </Tabs>
    </Flex>
  );
}

interface LoaderProps {
  reload: () => void;
}

function Loader(props: LoaderProps) {
  useInterval(() => {
    props.reload();
  }, 3000);
  return (
    <Center height="32">
      <Spinner size={"xl"} />
    </Center>
  );
}

interface BestDaysChartProps {
  subredditName: string;
  series: {
    Monday: number;
    Tuesday: number;
    Wednesday: number;
    Thursday: number;
    Friday: number;
    Saturday: number;
    Sunday: number;
  };
}

function BestDaysPieChart(props: BestDaysChartProps) {
  const { colorMode, toggleColorMode } = useColorMode();

  const theme: ApexTheme = {
    mode: colorMode === "dark" ? "dark" : "light",
  };

  const series = [
    props.series.Monday,
    props.series.Tuesday,
    props.series.Wednesday,
    props.series.Thursday,
    props.series.Friday,
    props.series.Saturday,
    props.series.Sunday,
  ];
  const options: ApexOptions = {
    chart: {
      width: "100%",
      type: "pie",
      background: "rgba(0, 0, 0, 0.0)",
    },
    labels: [
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ],
    plotOptions: {
      pie: {
        dataLabels: {
          offset: -5,
        },
      },
    },
    dataLabels: {
      // @ts-ignore
      formatter(val: number, opts: any) {
        const name = opts.w.globals.labels[opts.seriesIndex];
        return [name, val.toFixed(1) + "%"];
      },
    },
    theme,
    legend: {
      show: false,
    },
  };
  return (
    <>
      <Heading fontWeight={"medium"} fontSize={"2xl"}>
        Best day to post on r/{props.subredditName} by day of the week:
      </Heading>
      <ReactApexChart
        options={options}
        series={series}
        type="pie"
        height={350}
      />
    </>
  );
}

interface BestHoursColumnChartProps {
  subredditName: string;
  series: number[];
}

function BestHoursColumnChart(props: BestHoursColumnChartProps) {
  const { colorMode, toggleColorMode } = useColorMode();

  const theme: ApexTheme = {
    mode: colorMode === "dark" ? "dark" : "light",
  };

  const series = [
    {
      data: props.series,
    },
  ];
  const options: ApexOptions = {
    chart: {
      type: "bar",
      background: "rgba(0, 0, 0, 0.0)",
      toolbar: {
        show: false,
      },
    },
    plotOptions: {
      bar: {
        borderRadius: 4,
        horizontal: true,
      },
    },
    dataLabels: {
      enabled: false,
    },
    theme,
    xaxis: {
      categories: hourLabels,
    },
    tooltip: {
      y: {
        title: {
          formatter: function () {
            return "";
          },
        },
      },
    },
  };

  return (
    <>
      <Heading fontWeight={"medium"} fontSize={"2xl"}>
        Best hours to post on r/{props.subredditName}:
      </Heading>
      <ReactApexChart
        options={options}
        series={series}
        type="bar"
        height={600}
      />
    </>
  );
}

interface TopContentCreatorProps {
  rows: HighestScoringCreatorData[];
}

function TopContentCreators(props: TopContentCreatorProps) {
  const columns: Column<HighestScoringCreatorData>[] = [
    {
      header: "Creator",
      transformer: (row) => (
        <Link
          as={RouterLink}
          to={Paths.CreatorInsights + `?user=${row.author}`}
        >
          <Text>{row.author}</Text>
        </Link>
      ),
    },
    {
      header: "Total Score (past year)",
      transformer: (row) => row.score.toLocaleString(),
    },
    {
      header: "",
      transformer: (row) => (
        <>
          <IconButton
            isExternal
            as={Link}
            href={`https://reddit.com/u/${row.author}`}
            variant={"ghost"}
            aria-label={`go to u/${row.author} on Reddit`}
            icon={<FiExternalLink />}
          />
          {row.nsfw && <Badge colorScheme={"red"}>NSFW</Badge>}
        </>
      ),
    },
  ];
  return <RPTable columns={columns} rows={props.rows}></RPTable>;
}

interface ConsistentContentCreatorsProps {
  rows: MostConsistentCreatorData[];
}

function ConsistentContentCreators(props: ConsistentContentCreatorsProps) {
  const columns: Column<MostConsistentCreatorData>[] = [
    {
      header: "Creator",
      transformer: (row) => (
        <Link
          as={RouterLink}
          to={Paths.CreatorInsights + `?user=${row.author}`}
        >
          <Text>{row.author}</Text>
        </Link>
      ),
    },
    {
      header: "Number of Top Posts (past year)",
      transformer: (row) => row.total_posts.toLocaleString(),
    },
    {
      header: "",
      transformer: (row) => (
        <>
          <IconButton
            isExternal
            as={Link}
            href={`https://reddit.com/u/${row.author}`}
            variant={"ghost"}
            aria-label={`go to u/${row.author} on Reddit`}
            icon={<FiExternalLink />}
          />
          {row.nsfw && <Badge colorScheme={"red"}>NSFW</Badge>}
        </>
      ),
    },
  ];
  return <RPTable columns={columns} rows={props.rows}></RPTable>;
}
