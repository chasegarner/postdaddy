import {
  Badge,
  Box,
  Button,
  Center,
  Divider,
  Flex,
  FormControl,
  FormErrorMessage,
  Grid,
  GridItem,
  Heading,
  IconButton,
  Image,
  Input,
  InputGroup,
  InputLeftAddon,
  Link,
  Spinner,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  useBreakpointValue,
  useInterval,
  useToken,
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
  TopTitleData,
  WordFrequency,
} from "../../api/subreddits";
import { ImageWithOverlay } from "../../components/ImageWithOverlay";
import RPTable, { Column } from "../../components/RPTable";
import { useUserInfo } from "../../context/UserInfoContext";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import Masonry, { ResponsiveMasonry } from "react-responsive-masonry";
import { runSimpleGetRequest } from "../../utils";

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

export function SubredditAnalysisView() {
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
        <BestTimesHeatmap
          series={series.heatmapSeries}
          subredditName={currentSubreddit}
        />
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
      <Grid templateColumns={"1fr 1fr"} gap={"5"}>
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
        <TitleWordsColumnsChart
          subredditName={currentSubreddit}
          data={subredditStatisticsResponse.title.words}
          total={subredditStatisticsResponse.title.total}
        />
        <TopTitlesTable
          subredditName={currentSubreddit}
          data={subredditStatisticsResponse.title.top}
        />
      </>
    );
    contentInspiration = (
      <>
        <ContentGrid
          subredditName={currentSubreddit}
          data={subredditStatisticsResponse.title.top}
        />
      </>
    );
  } else {
    charts = null;
    topCreators = null;
    titleAnalysis = null;
    contentInspiration = null;
  }

  return (
    <Flex direction="column" align="stretch" px={10} pb={2}>
      <HeadingGroup
        title="Subreddit Insights"
        description="Discover the best times to post for the highest possible engagement."
      />
      <Divider mt={4} mb={6}></Divider>
      <FormControl
        isInvalid={
          subredditStatisticsResponse !== undefined &&
          subredditStatisticsResponse.status === "failed"
        }
      >
        <Grid
          templateColumns={useBreakpointValue({ base: "1fr", sm: "4fr 1fr" })}
          gap={"5"}
          mb="3"
        >
          <GridItem>
            <InputGroup>
              <InputLeftAddon>r/</InputLeftAddon>
              <Input
                isReadOnly={
                  subredditStatisticsResponse === undefined ||
                  subredditStatisticsResponse.status === "pending"
                }
                value={formSubredditValue}
                onChange={(e) => setFormSubredditValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setSearchParams(
                      { name: formSubredditValue, view: currentView },
                      { replace: true }
                    );
                  }
                }}
              ></Input>
            </InputGroup>
          </GridItem>
          <GridItem>
            <Button
              isLoading={
                subredditStatisticsResponse === undefined ||
                subredditStatisticsResponse.status === "pending"
              }
              loadingText={"Analyzing..."}
              width={"100%"}
              colorScheme="blue"
              onClick={() =>
                setSearchParams(
                  { name: formSubredditValue, view: currentView },
                  { replace: true }
                )
              }
            >
              Analyze Subreddit
            </Button>
          </GridItem>
        </Grid>
        <FormErrorMessage>
          {subredditStatisticsResponse !== undefined &&
            subredditStatisticsResponse.status === "failed" &&
            subredditStatisticsResponse.reason}
        </FormErrorMessage>
      </FormControl>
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

interface BestTimesHeatmapProps {
  series: ApexAxisChartSeries;
  subredditName: string;
}

function BestTimesHeatmap(props: BestTimesHeatmapProps) {
  const options: ApexOptions = {
    chart: {
      height: 350,
      fontFamily: "InterVariable,-apple-system,system-ui,sans-serif",
      selection: {
        enabled: false,
      },
      type: "heatmap",
      toolbar: {
        show: false,
      },
      zoom: {
        enabled: false,
      },
    },
    dataLabels: {
      enabled: true,
    },
    colors: ["#38A169"],
    plotOptions: {
      heatmap: {
        radius: 5,
      },
    },
    tooltip: {},
  };

  return (
    <>
      <Heading fontWeight={"medium"} fontSize={"2xl"}>
        Best time to post on r/{props.subredditName} by day and hour:
      </Heading>
      <ReactApexChart
        options={options}
        series={props.series}
        type="heatmap"
        height={350}
      />
    </>
  );
}

interface Range {
  max: number;
  min: number;
}

interface Point {
  x: string;
  y: number;
}

const offset = (arr: any[], offset: number) => [
  ...arr.slice(offset),
  ...arr.slice(0, offset),
];

function generateSeries(
  utcHeatmapData: number[],
  userTimezone: string | null,
  use24HourTime: boolean
) {
  const utcOffset = 7;
  const localHeatmapData = offset(utcHeatmapData, utcOffset);
  const days = [
    "Saturday",
    "Friday",
    "Thursday",
    "Wednesday",
    "Tuesday",
    "Monday",
    "Sunday",
  ];

  const mondayData = localHeatmapData.slice(24 * 0, 24 * 1);
  const tuesdayData = localHeatmapData.slice(24 * 1, 24 * 2);
  const wednesdayData = localHeatmapData.slice(24 * 2, 24 * 3);
  const thursdayData = localHeatmapData.slice(24 * 3, 24 * 4);
  const fridayData = localHeatmapData.slice(24 * 4, 24 * 5);
  const saturdayData = localHeatmapData.slice(24 * 5, 24 * 6);
  const sundayData = localHeatmapData.slice(24 * 6, 24 * 7);

  const dataDays = [
    saturdayData,
    fridayData,
    thursdayData,
    wednesdayData,
    tuesdayData,
    mondayData,
    sundayData,
  ];

  const heatmapSeries = dataDays.map((data, index) => {
    return {
      name: days[index],
      data: tagData(data),
    };
  });

  const dailyPieSeries = {
    Monday: sum(mondayData),
    Tuesday: sum(tuesdayData),
    Wednesday: sum(wednesdayData),
    Thursday: sum(thursdayData),
    Friday: sum(fridayData),
    Saturday: sum(saturdayData),
    Sunday: sum(sundayData),
  };

  const hourlyColumnSeries = computeHourlySeries(localHeatmapData);

  return {
    heatmapSeries,
    dailyPieSeries,
    hourlyColumnSeries,
  };
}

function computeHourlySeries(localHeatmapData: number[]) {
  const data = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ];

  for (let i = 0; i < localHeatmapData.length; ++i) {
    (data[i % data.length] as any) += localHeatmapData[i];
  }

  return data;
}

function sum(values: number[]) {
  return values.reduce(
    (runningTotal, currentNumber) => runningTotal + currentNumber,
    0
  );
}

const hourLabels = [
  "12am",
  "1am",
  "2am",
  "3am",
  "4am",
  "5am",
  "6am",
  "7am",
  "8am",
  "9am",
  "10am",
  "11am",
  "12pm",
  "1pm",
  "2pm",
  "3pm",
  "4pm",
  "5pm",
  "6pm",
  "7pm",
  "8pm",
  "9pm",
  "10pm",
  "11pm",
];

function tagData(data: number[]) {
  const seriesData = [];
  for (let i = 0; i < hourLabels.length; ++i) {
    seriesData.push({
      x: hourLabels[i] ?? "",
      y: data[i] ?? 0,
    });
  }
  return seriesData;
}

function random(range: Range) {
  return Math.round(Math.random() * (range.max - range.min) + range.min);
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
  const series = [
    {
      data: props.series,
    },
  ];
  const options: ApexOptions = {
    chart: {
      type: "bar",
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
    xaxis: {
      categories: hourLabels,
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
        <Link isExternal href={`https://reddit.com/u/${row.author}`}>
          {row.author}
        </Link>
      ),
    },
    {
      header: "Total Score",
      transformer: (row) => row.score.toLocaleString(),
    },
    {
      header: "",
      transformer: (row) => (
        <IconButton
          isExternal
          as={Link}
          href={`https://reddit.com/u/${row.author}`}
          variant={"ghost"}
          aria-label={`go to u/${row.author} on Reddit`}
          icon={<FiExternalLink />}
        />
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
        <Link isExternal href={`https://reddit.com/u/${row.author}`}>
          {row.author}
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
        <IconButton
          isExternal
          as={Link}
          href={`https://reddit.com/u/${row.author}`}
          variant={"ghost"}
          aria-label={`go to u/${row.author} on Reddit`}
          icon={<FiExternalLink />}
        />
      ),
    },
  ];
  return <RPTable columns={columns} rows={props.rows}></RPTable>;
}

interface TopTitlesTableProps {
  data: TopTitleData[];
  subredditName: string;
}

function TopTitlesTable(props: TopTitlesTableProps) {
  const columns: Column<TopTitleData>[] = [
    {
      header: "Title",
      transformer: (row) => row.title,
      // <Link isExternal href={`https://reddit.com/u/${row.author}`}>
      //   {row.author}
      // </Link>
    },
    {
      header: "Score",
      transformer: (row) => row.score.toLocaleString(),
    },
    {
      header: "Author",
      transformer: (row) => row.author,
    },
    {
      header: "",
      transformer: (row) => (
        <>
          <IconButton
            isExternal
            as={Link}
            href={`https://reddit.com${row.permalink}`}
            variant={"ghost"}
            aria-label={`go to u/${row.author} on Reddit`}
            icon={<FiExternalLink />}
          />
          {row.nsfw && <Badge colorScheme={"red"}>NSFW</Badge>}
        </>
      ),
    },
  ];
  return (
    <>
      <Heading fontWeight={"medium"} fontSize={"2xl"}>
        Top titles on r/{props.subredditName}:
      </Heading>
      <RPTable columns={columns} rows={props.data}></RPTable>
    </>
  );
}

interface TitleWordsColumnsChartProps {
  subredditName: string;
  data: WordFrequency[];
  total: number;
}

function TitleWordsColumnsChart(props: TitleWordsColumnsChartProps) {
  const series = [
    {
      data: props.data.map((item) =>
        Math.round((item.frequency / props.total) * 100)
      ),
    },
  ];
  const options: ApexOptions = {
    chart: {
      type: "bar",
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
    xaxis: {
      categories: props.data.map((item) => item.word),
    },
  };

  return (
    <>
      <Heading fontWeight={"medium"} fontSize={"2xl"}>
        Most successful words on r/{props.subredditName}:
      </Heading>
      <ReactApexChart options={options} series={series} type="bar" />
    </>
  );
}

interface ContentGridProps {
  data: TopTitleData[];
  subredditName: string;
}

function ContentGrid(props: ContentGridProps) {
  // const [base, sm, md] = useToken("breakpoints", ["base", "sm", "md"]);
  // console.log(`${base} ${sm} ${md}`)

  const [links, setLinks] = React.useState<string[] | undefined>(undefined);

  async function processLinks() {
    const resolvedLinks = await Promise.all(
      props.data
        .filter((item) => item.src !== null && isImage(item.src))
        .map(async (link) => await transformEmbedLink(link.src!))
    );

    setLinks(resolvedLinks);
  }

  React.useEffect(() => {
    processLinks();
  }, []);

  if (links === undefined) {
    return <Spinner size={"xl"} />;
  }

  return (
    <ResponsiveMasonry columnsCountBreakPoints={{ 0: 1, 480: 2, 768: 3 }}>
      <Masonry gutter="1em">
        {props.data
          .filter((item) => item.src !== null && isImage(item.src))
          .slice(0, 10)
          .map((src, index) => {
            if (!src.src) {
              return null;
            }
            return (
              <ImageWithOverlay
                nsfw={src.nsfw}
                key={index}
                borderRadius="xl"
                src={links[index]}
                alt={src.title}
              />
            );
          })}
      </Masonry>
    </ResponsiveMasonry>
  );
}

async function transformEmbedLink(link: string) {
  if (link.startsWith("https://i.imgur.com") && link.endsWith(".gifv")) {
    return link.replace("gifv", "mp4");
  }
  if (link.includes("gfycat.com")) {
    const parts = link.split("/");
    const id = parts[parts.length - 1];
    const response = await runSimpleGetRequest(
      `https://api.gfycat.com/v1/gfycats/${id}`
    );
    if (response.status == 200) {
      const url = response.body?.gfyItem?.mobileUrl;
      if (url === undefined) {
        return link;
      } else {
        return url;
      }
    } else {
      return link;
    }
  }
  if (link.includes("redgifs.com")) {
    const parts = link.split("/");
    const id = parts[parts.length - 1];
    const response = await runSimpleGetRequest(
      `https://api.redgifs.com/v2/gifs/${id}`
    );
    if (response.status == 200) {
      const url = response.body?.gif?.urls?.sd;
      if (url === undefined) {
        return link;
      } else {
        return url;
      }
    } else {
      return link;
    }
  }
  return link;
}

function isImage(link: string) {
  return (
    link.startsWith("https://i.imgur.com") ||
    link.includes("gfycat.com") ||
    link.includes("redgifs.com") ||
    link.startsWith("https://preview.redd.it") ||
    link.endsWith(".jpg") ||
    link.endsWith(".png") ||
    link.endsWith(".gif")
  );
}
