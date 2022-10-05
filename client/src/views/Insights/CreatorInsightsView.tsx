import {
  Center,
  Divider,
  Flex,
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
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { TargetSelectionInput } from "./components/TargetSelectionInput";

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
  const [searchParams, setSearchParams] = useSearchParams();
  const [formRedditUser, setFormRedditUser] = React.useState(
    getLastRedditUser()
  );
  const [redditUser, setRedditUser] = React.useState(getLastRedditUser());
  const [view, setView] = React.useState<View>(getLastView());
  const [creatorInsightsResponse, setCreatorInsightsResponse] = React.useState<
    GetCreatorInsightsResponse | undefined
  >();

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

  async function loadUserData() {
    const subredditToLoad = redditUser;
    if (!subredditToLoad) {
      return;
    }
    const [success, response] = await getCreatorData(subredditToLoad);
    if (success) {
      setCreatorInsightsResponse(response);
      if (response.status === "ready") {
        setLastRedditUser(subredditToLoad);
      }
    }
  }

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

  const tabIndex = (tabsToViews as any)[view] ?? 0;
  const userIsInvalid =
    creatorInsightsResponse !== undefined &&
    creatorInsightsResponse.status === "failed";

  return (
    <Flex direction="column" align="stretch" px={10} pb={2}>
      <HeadingGroup
        title="Creator Insights"
        description="Get inspired by the best Reddit creators."
      />
      <Divider mt={4} mb={6}></Divider>
      <TargetSelectionInput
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
          <TabPanel>2 for {redditUser}</TabPanel>
          <TabPanel>3 for {redditUser}</TabPanel>
          <TabPanel>4 for {redditUser}</TabPanel>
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
