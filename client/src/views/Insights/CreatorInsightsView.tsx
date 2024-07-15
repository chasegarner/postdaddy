import {
  Center,
  Divider,
  Heading,
  Spinner,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Text,
  useInterval,
} from "@chakra-ui/react";
import React from "react";
import { useSearchParams } from "react-router-dom";
import { getCreatorData, GetCreatorInsightsResponse } from "../../api/creators";
import { Card } from "../../components/Card";
import { useDatePreferences } from "../../context/ApplicationStateContext";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { BestTimesHeatmap } from "./components/BestTimesHeatmap";
import { CreatorSelectionInput } from "./components/CreatorSelectionInput";
import { TopTitlesTable } from "./components/TopTitlesTable";
import { WordFrequencyChart } from "./components/WordFrequencyChart";
import { generateSeries } from "./series";

const userQueryParamName = "user";
const viewQueryParamName = "view";

type View = "posts" | "comments";

const tabsToViews: Record<View, number> = {
  // subreddits: 0,
  posts: 0,
  comments: 1,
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
  const { timezone, use24HourTime, firstDay } = useDatePreferences();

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
    setCreatorInsightsResponse(undefined);
    loadUserData();
  }, [redditUser]);

  React.useEffect(() => {
    setLastView(view ?? "posts");
  }, [view]);

  const currentCreator = searchParams.get("user") ?? getLastRedditUser();
  const currentView = searchParams.get("view") ?? "times";
  const tabIndex = (tabsToViews as any)[view] ?? 0;

  function handleTabChange(index: number) {
    // if (index === 0) {
    //   searchParams.set(viewQueryParamName, "subreddits");
    // } else
    if (index === 0) {
      searchParams.set(viewQueryParamName, "posts");
    } else if (index === 1) {
      searchParams.set(viewQueryParamName, "comments");
    }
    setSearchParams(searchParams);
  }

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

  // let charts: React.ReactElement | null;
  // let topCreators: React.ReactElement | null;
  let postAnalysis: React.ReactElement | null;
  let commentAnalysis: React.ReactElement | null;

  if (
    creatorInsightsResponse !== undefined &&
    creatorInsightsResponse.status === "ready"
  ) {
    const postSeries = generateSeries(
      creatorInsightsResponse.posts.time,
      undefined,
      timezone,
      use24HourTime,
      firstDay,
    );
    const commentSeries = generateSeries(
      creatorInsightsResponse.comments.time,
      undefined,
      timezone,
      use24HourTime,
      firstDay,
    );
    commentAnalysis = (
      <>
        <Heading fontSize="2xl" fontWeight="medium">
          Times when {`u/${redditUser}`} comments:
        </Heading>
        <Card>
          <BestTimesHeatmap series={commentSeries.heatmapSeries} />
        </Card>
        <Heading fontSize="2xl" fontWeight="medium">
          Most used words in comments:
        </Heading>
        <Card>
          <WordFrequencyChart
            data={creatorInsightsResponse.comments.words}
            total={creatorInsightsResponse.comments.total}
          />
        </Card>
        <Heading fontSize="2xl" fontWeight="medium">
          Top comments:
        </Heading>
        <TopTitlesTable
          data={creatorInsightsResponse.comments.top}
          variant="creator"
        />
      </>
    );
    postAnalysis = (
      <>
        <Heading fontSize="2xl" fontWeight="medium">
          Times when {`u/${redditUser}`} posts:
        </Heading>
        <Card>
          <BestTimesHeatmap series={postSeries.heatmapSeries} />
        </Card>
        <Heading fontSize="2xl" fontWeight="medium">
          Most used words in post titles:
        </Heading>
        <WordFrequencyChart
          data={creatorInsightsResponse.posts.words}
          total={creatorInsightsResponse.posts.total}
        />
        <Heading fontSize="2xl" fontWeight="medium">
          Top post titles:
        </Heading>
        <Card>
          <TopTitlesTable
            data={creatorInsightsResponse.posts.top}
            variant="creator"
          />
        </Card>
      </>
    );
  } else if (
    creatorInsightsResponse !== undefined &&
    creatorInsightsResponse.status === "unavailable"
  ) {
    commentAnalysis = <Text>Indexing is disabled</Text>;
    postAnalysis = <Text>Indexing is disabled</Text>;
  } else {
    // charts = null;
    // topCreators = null;
    commentAnalysis = null;
    postAnalysis = null;
  }

  return (
    <>
      <HeadingGroup
        description="Get inspired by the best Reddit creators."
        title="Creator Insights"
      />
      <Divider mb={6} mt={4} />
      <CreatorSelectionInput
        errorMessage={
          userIsInvalid ? creatorInsightsResponse.reason : undefined
        }
        initialValue={currentCreator}
        inputDisplayPrefix="u/"
        isInvalid={userIsInvalid}
        isLoading={
          creatorInsightsResponse === undefined ||
          creatorInsightsResponse.status === "pending"
        }
        onSubmit={(value) => {
          setCreatorInsightsResponse(undefined);
          searchParams.set(userQueryParamName, value);
          setSearchParams(searchParams);
        }}
      />
      <Tabs
        index={tabIndex}
        isFitted
        isManual
        onChange={handleTabChange}
        size="lg"
      >
        <TabList>
          {/* <Tab>Subreddit Stats</Tab> */}
          <Tab>Post Stats</Tab>
          <Tab>Comment Stats</Tab>
        </TabList>
        {(creatorInsightsResponse === undefined ||
          creatorInsightsResponse.status === "pending") && (
          <Loader reload={loadUserData} />
        )}
        <TabPanels>
          {/* <TabPanel>1 for {redditUser}</TabPanel> */}
          <TabPanel>{postAnalysis}</TabPanel>
          <TabPanel>{commentAnalysis}</TabPanel>
        </TabPanels>
      </Tabs>
    </>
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
      <Spinner size="xl" />
    </Center>
  );
}
