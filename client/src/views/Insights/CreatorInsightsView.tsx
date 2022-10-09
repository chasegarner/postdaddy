import {
  Center,
  Divider,
  Flex,
  Heading,
  Spinner,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  useInterval,
} from "@chakra-ui/react";
import React from "react";
import { useSearchParams } from "react-router-dom";
import { getCreatorData, GetCreatorInsightsResponse } from "../../api/creators";
import { useUserInfo } from "../../context/UserInfoContext";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { BestTimesHeatmap } from "./components/BestTimesHeatmap";
import { ContentGallery } from "./components/ContentGallery";
import { TargetSelectionInput } from "./components/TargetSelectionInput";
import { TopTitlesTable } from "./components/TopTitlesTable";
import { WordFrequencyChart } from "./components/WordFrequencyChart";
import { generateSeries } from "./series";

const userQueryParamName = "user";
const viewQueryParamName = "view";

type View = "subreddits" | "posts" | "comments" | "gallery";

const tabsToViews: Record<View, number> = {
  subreddits: 0,
  posts: 1,
  comments: 2,
  gallery: 3,
};

function getLastRedditUser() {
  return localStorage.getItem("last-analyzed-user") ?? "spez";
}

function setLastRedditUser(name: string) {
  localStorage.setItem("last-analyzed-user", name);
}

function getLastView(): View {
  return (
    (localStorage.getItem("last-user-analysis-view") as View) ?? "subreddits"
  );
}

function setLastView(view: string) {
  localStorage.setItem("last-user-analysis-view", view);
}

export function CreatorInsightsView() {
  const userInfo = useUserInfo();
  const settings = userInfo.state.userInfo.settings;

  const [searchParams, setSearchParams] = useSearchParams();
  const [redditUser, setRedditUser] = React.useState(getLastRedditUser());
  const [view, setView] = React.useState<View>(getLastView());

  React.useEffect(() => {
    if (searchParams.get(userQueryParamName) === null) {
      searchParams.set(userQueryParamName, getLastRedditUser());
      setSearchParams(searchParams);
    }

    if (searchParams.get(viewQueryParamName) === null) {
      searchParams.set(viewQueryParamName, getLastView());
      setSearchParams(searchParams);
    }

    setRedditUser(searchParams.get(userQueryParamName)!);
    setView(searchParams.get(viewQueryParamName)! as View);
  }, [searchParams]);

  React.useEffect(() => {
    setFormRedditUser(redditUser);
    setCreatorInsightsResponse(undefined);
    loadUserData();
  }, [redditUser]);

  React.useEffect(() => {
    setLastView(view ?? "subreddits");
  }, [view]);

  const currentCreator = searchParams.get("user") ?? getLastRedditUser();
  const currentView = searchParams.get("view") ?? "times";
  const tabIndex = (tabsToViews as any)[view] ?? 0;

  function handleTabChange(index: number) {
    if (index === 0) {
      searchParams.set(viewQueryParamName, "subreddits");
    } else if (index === 1) {
      searchParams.set(viewQueryParamName, "posts");
    } else if (index === 2) {
      searchParams.set(viewQueryParamName, "comments");
    } else if (index == 3) {
      searchParams.set(viewQueryParamName, "gallery");
    }
    setSearchParams(searchParams);
  }

  const [formRedditUser, setFormRedditUser] = React.useState(currentCreator);
  const [creatorInsightsResponse, setCreatorInsightsResponse] = React.useState<
    GetCreatorInsightsResponse | undefined
  >();

  async function loadUserData() {
    const userToLoad = searchParams.get("user");
    if (!userToLoad) {
      return;
    }
    const [success, response] = await getCreatorData(userToLoad);
    if (success) {
      setCreatorInsightsResponse(response);
      if (response.status === "ready") {
        setLastRedditUser(currentCreator);
      }
    }
  }

  const userIsInvalid =
    creatorInsightsResponse !== undefined &&
    creatorInsightsResponse.status === "failed";

  if (!settings) {
    return (
      <Center>
        <Spinner size={"xl"} />
      </Center>
    );
  }

  // let charts: React.ReactElement | null;
  // let topCreators: React.ReactElement | null;
  let postAnalysis: React.ReactElement | null;
  let commentAnalysis: React.ReactElement | null;
  let postGallery: React.ReactElement | null;

  if (
    creatorInsightsResponse !== undefined &&
    creatorInsightsResponse.status === "ready"
  ) {
    const postSeries = generateSeries(
      creatorInsightsResponse.posts.time,
      settings.timezone,
      settings.use_24_hour_time
    );
    const commentSeries = generateSeries(
      creatorInsightsResponse.comments.time,
      settings.timezone,
      settings.use_24_hour_time
    );
    // charts = (
    //   <>
    //     <Heading fontWeight={"medium"} fontSize={"2xl"}>
    //       Best time to post on r/{currentSubreddit} by day and hour:
    //     </Heading>
    //     <BestTimesHeatmap series={series.heatmapSeries} />
    //     <BestDaysPieChart
    //       series={series.dailyPieSeries}
    //       subredditName={currentSubreddit}
    //     />
    //     <BestHoursColumnChart
    //       subredditName={currentSubreddit}
    //       series={series.hourlyColumnSeries}
    //     />
    //   </>
    // );
    // topCreators = (
    //   <Grid templateColumns={"1fr 1fr"} gap={"5"}>
    //     <GridItem>
    //       <Heading fontWeight={"medium"} fontSize={"2xl"}>
    //         Top creators on r/{currentSubreddit}:
    //       </Heading>
    //     </GridItem>
    //     <GridItem>
    //       <Heading fontWeight={"medium"} fontSize={"2xl"}>
    //         Most frequent creators on r/{currentSubreddit}:
    //       </Heading>
    //     </GridItem>
    //     <GridItem>
    //       <TopContentCreators
    //         rows={subredditStatisticsResponse.creator.highest_scoring}
    //       />
    //     </GridItem>
    //     <GridItem>
    //       <ConsistentContentCreators
    //         rows={subredditStatisticsResponse.creator.most_consistent}
    //       />
    //     </GridItem>
    //   </Grid>
    // );
    commentAnalysis = (
      <>
        <Heading fontWeight={"medium"} fontSize={"2xl"}>
          Times when {`u/${redditUser}`} comments:
        </Heading>
        <BestTimesHeatmap series={commentSeries.heatmapSeries} />
        <Heading fontWeight={"medium"} fontSize={"2xl"}>
          Most used words in comments:
        </Heading>
        <WordFrequencyChart
          data={creatorInsightsResponse.comments.words}
          total={creatorInsightsResponse.comments.total}
        />
        <Heading fontWeight={"medium"} fontSize={"2xl"}>
          Top comments:
        </Heading>
        <TopTitlesTable
          variant="creator"
          data={creatorInsightsResponse.comments.top}
        />
      </>
    );
    postAnalysis = (
      <>
        <Heading fontWeight={"medium"} fontSize={"2xl"}>
          Times when {`u/${redditUser}`} posts:
        </Heading>
        <BestTimesHeatmap series={postSeries.heatmapSeries} />
        <Heading fontWeight={"medium"} fontSize={"2xl"}>
          Most used words in post titles:
        </Heading>
        <WordFrequencyChart
          data={creatorInsightsResponse.posts.words}
          total={creatorInsightsResponse.posts.total}
        />
        <Heading fontWeight={"medium"} fontSize={"2xl"}>
          Top post titles:
        </Heading>
        <TopTitlesTable
          variant="creator"
          data={creatorInsightsResponse.posts.top}
        />
      </>
    );
    postGallery = (
      <>
        <ContentGallery data={creatorInsightsResponse.posts.top} />
      </>
    );
  } else {
    // charts = null;
    // topCreators = null;
    commentAnalysis = null;
    postAnalysis = null;
    postGallery = null;
  }

  return (
    <Flex direction="column" align="stretch" px={10} pb={2}>
      <HeadingGroup
        title="Creator Insights"
        description="Get inspired by the best Reddit creators."
      />
      <Divider mt={4} mb={6}></Divider>
      <TargetSelectionInput
        targetName="Creator"
        value={formRedditUser}
        onChange={(newValue) => setFormRedditUser(newValue)}
        onSubmit={(newValue) => {
          searchParams.set(userQueryParamName, newValue);
          setSearchParams(searchParams);
        }}
        isInvalid={userIsInvalid}
        isLoading={
          creatorInsightsResponse === undefined ||
          creatorInsightsResponse.status === "pending"
        }
        errorMessage={
          userIsInvalid ? creatorInsightsResponse.reason : undefined
        }
        inputDisplayPrefix={"u/"}
      />
      <Tabs
        isFitted
        size={"lg"}
        index={tabIndex}
        onChange={handleTabChange}
        isManual
      >
        <TabList>
          <Tab>Subreddit Stats</Tab>
          <Tab>Post Stats</Tab>
          <Tab>Comment Stats</Tab>
          <Tab>Post Gallery</Tab>
        </TabList>
        {(creatorInsightsResponse === undefined ||
          creatorInsightsResponse.status === "pending") && (
          <Loader reload={loadUserData} />
        )}
        <TabPanels>
          <TabPanel>1 for {redditUser}</TabPanel>
          <TabPanel>{postAnalysis}</TabPanel>
          <TabPanel>{commentAnalysis}</TabPanel>
          <TabPanel>{postGallery}</TabPanel>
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
