import {
  Badge,
  Center,
  Divider,
  Grid,
  GridItem,
  Heading,
  IconButton,
  Link,
  Spinner,
  Stack,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Text,
  useInterval,
} from "@chakra-ui/react";
import React from "react";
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
import { BestTimesHeatmap } from "./components/BestTimesHeatmap";
import { Link as RouterLink } from "react-router-dom";
import { Paths } from "../../routes";
import { ContentGallery } from "../Inspiration/ContentGallery";
import { WordFrequencyChart } from "./components/WordFrequencyChart";
import { generateSeries } from "./series";
import { TopTitlesTable } from "./components/TopTitlesTable";
import { BestHoursBarChart } from "./components/BestHoursChart";
import { BestDaysPieChart } from "./components/BestDaysChart";
import { SubredditSelectionInput } from "./components/SubredditSelectionInput";
import { Card } from "../../components/Card";
import { NGramTable } from "./components/NGramTable";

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
        <Card>
          <BestTimesHeatmap series={series.heatmapSeries} />
        </Card>
        <Grid autoRows={"1fr"} templateColumns={"1fr 1fr"} gap={"10"}>
          <GridItem>
            <Heading fontWeight={"medium"} fontSize={"2xl"}>
              Best day to post on r/{subredditName} by day of the week:
            </Heading>
            <Card>
              <BestDaysPieChart
                series={series.dailyPieSeries}
                subredditName={currentSubreddit}
              />
            </Card>
          </GridItem>
          <GridItem>
            <Heading fontWeight={"medium"} fontSize={"2xl"}>
              Best upcoming times to post on r/{subredditName}:
            </Heading>
            <Card>...</Card>
          </GridItem>
        </Grid>
        <Heading fontWeight={"medium"} fontSize={"2xl"}>
          Best hours to post on r/{subredditName}:
        </Heading>
        <Card>
          <BestHoursBarChart series={series.hourlyColumnSeries} />
        </Card>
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
          Most frequent title words in top posts for r/{subredditName}:
        </Heading>
        <Card>
          <WordFrequencyChart
            data={subredditStatisticsResponse.title.words}
            total={subredditStatisticsResponse.title.total}
          />
        </Card>
        <Heading fontWeight={"medium"} fontSize="2xl">
          Top phrases on r/{subredditName}:
        </Heading>
        <Stack direction={"row"}>
          <NGramTable data={subredditStatisticsResponse.title.phrases[2]} />
          <NGramTable data={subredditStatisticsResponse.title.phrases[3]} />
          <NGramTable data={subredditStatisticsResponse.title.phrases[4]} />
          <NGramTable data={subredditStatisticsResponse.title.phrases[5]} />
        </Stack>
        <Heading fontWeight={"medium"} fontSize={"2xl"}>
          Top post titles on r/{subredditName}:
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
    <>
      <HeadingGroup
        title="Subreddit Insights"
        description="Discover the best times to post for the highest possible engagement."
      />
      <Divider mt={4} mb={6}></Divider>
      <SubredditSelectionInput
        initialValue={subredditName}
        onSubmit={(newValue) => {
          setSubredditStatisticsResponse(undefined);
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
        <Loader
          reload={loadHeatmapData}
          subredditName={currentSubreddit}
          firstTime={subredditStatisticsResponse?.status === "pending"}
        />
      )}
      {subredditStatisticsResponse?.status === "ready" && (
        <Tabs
          mt="3"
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
            {/* <Tab>Similar Subreddits</Tab> */}
          </TabList>

          <TabPanels>
            <TabPanel>{charts}</TabPanel>
            <TabPanel>{topCreators}</TabPanel>
            <TabPanel>{titleAnalysis}</TabPanel>
            <TabPanel>{contentInspiration}</TabPanel>
          </TabPanels>
        </Tabs>
      )}
    </>
  );
}

interface LoaderProps {
  reload: () => void;
  subredditName: string;
  firstTime: boolean;
}

function Loader(props: LoaderProps) {
  useInterval(() => {
    props.reload();
  }, 3000);
  return (
    <Center height="32">
      <Stack spacing={8} mt={8} align={"center"}>
        <Spinner size={"xl"} />
        {!props.firstTime && (
          <Text>
            Loading insights for{" "}
            <Text as="b" fontWeight={"semibold"}>
              r/{props.subredditName}
            </Text>
            ...
          </Text>
        )}
        {props.firstTime && (
          <Text>
            PostWiz is analyzing{" "}
            <Text as="b" fontWeight={"semibold"}>
              r/{props.subredditName}
            </Text>{" "}
            for the first time. This may take up to 30 seconds.
          </Text>
        )}
      </Stack>
    </Center>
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
  return (
    <RPTable
      columns={columns}
      rows={props.rows}
      keyGetter={(row) => row.author}
    />
  );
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
  return (
    <RPTable
      columns={columns}
      rows={props.rows}
      keyGetter={(row) => row.author}
    />
  );
}
