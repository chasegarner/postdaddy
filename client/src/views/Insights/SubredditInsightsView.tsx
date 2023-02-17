import {
  Box,
  Center,
  Container,
  Grid,
  GridItem,
  Heading,
  Spinner,
  Stack,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
} from "@chakra-ui/react";
import React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  getSubredditData,
  GetSubredditInsightsResponse,
  getSubredditMedia,
  GetSubredditMediaResponse,
} from "../../api/subreddits";
import { useApplicationContext } from "../../context/UserInfoContext";
import { BestTimesHeatmap } from "./components/BestTimesHeatmap";
import { WordFrequencyChart } from "./components/WordFrequencyChart";
import { generateSeries } from "./series";
import { TopTitlesTable } from "./components/TopTitlesTable";
import { BestHoursBarChart } from "./components/BestHoursChart";
import { BestDaysPieChart } from "./components/BestDaysChart";
import { SubredditSelectionInput } from "./components/SubredditSelectionInput";
import { Card } from "../../components/Card";
import { NGramTable } from "./components/NGramTable";
import { IndexLoader } from "../../components/IndexLoader";
import { Paths } from "../../routes";
import { setPageTitle } from "../../utils";
import { TopScoringCreators } from "./components/TopScoringCreators";
import { MostConsistentCreators } from "./components/MostConsistentCreators";
import { BestDateCard } from "./components/BestDateCard";

function getLastSubreddit() {
  return localStorage.getItem("last-analyzed-subreddit") ?? "mildlyinteresting";
}

function setLastSubreddit(name: string) {
  localStorage.setItem("last-analyzed-subreddit", name);
}

export function SubredditInsightsView() {
  const appContext = useApplicationContext();
  const settings = appContext.user.settings;
  const navigate = useNavigate();

  const [searchParams, setSearchParams] = useSearchParams();
  const [subredditName, setSubredditName] = React.useState(getLastSubreddit());

  React.useEffect(() => {
    if (searchParams.get("name") === null) {
      searchParams.set("name", getLastSubreddit());
      setSearchParams(searchParams);
    }

    setSubredditName(searchParams.get("name")!);
  }, [searchParams]);

  React.useEffect(() => {
    setSubredditStatisticsResponse(undefined);
    loadSubredditData();
  }, [subredditName]);

  const currentSubreddit = searchParams.get("name") ?? getLastSubreddit();

  const [subredditStatisticsResponse, setSubredditStatisticsResponse] =
    React.useState<GetSubredditInsightsResponse | undefined>();
  const [subredditContentResponse, setSubredditContentResponse] =
    React.useState<GetSubredditMediaResponse | undefined>();

  React.useEffect(() => {
    setPageTitle(
      subredditStatisticsResponse
        ? `Insights: r/${currentSubreddit}`
        : "Subreddit Insights"
    );
  }, [subredditStatisticsResponse]);

  async function loadSubredditData() {
    const subredditToLoad = searchParams.get("name");
    if (!subredditToLoad) {
      return;
    }

    const subredditData = getSubredditData(subredditToLoad);
    const subredditMedia = getSubredditMedia(subredditToLoad, "year", 0, 20);

    const [subredditDataResults, subredditMediaResults] = await Promise.all([
      subredditData,
      subredditMedia,
    ]);

    const [success, response] = subredditDataResults;
    if (success) {
      setSubredditStatisticsResponse(response);
      if (response.status === "ready") {
        setLastSubreddit(currentSubreddit);
      }
    }

    const [mediaSuccess, mediaResponse] = subredditMediaResults;
    if (mediaSuccess) {
      setSubredditContentResponse(mediaResponse);
    }
  }

  if (!settings) {
    return (
      <Center>
        <Spinner size={"xl"} />
      </Center>
    );
  }

  let content: React.ReactElement | null;

  if (
    subredditStatisticsResponse !== undefined &&
    subredditStatisticsResponse.status === "ready" &&
    subredditContentResponse !== undefined &&
    subredditContentResponse.status === "ready"
  ) {
    const series = generateSeries(
      subredditStatisticsResponse.time.data,
      subredditStatisticsResponse.time.best,
      settings.timezone ?? undefined,
      settings.use_24_hour_time
    );
    content = (
      <>
        <Stack>
          <Heading fontWeight={"medium"} fontSize={"2xl"}>
            Best times to post on r/{currentSubreddit}:
          </Heading>

          <Card>
            <Tabs>
              <TabList>
                <Tab>By Day and Hour</Tab>
                <Tab>By Hour</Tab>
                <Tab>By Day</Tab>
              </TabList>
              <TabPanels>
                <TabPanel px="0">
                  <BestTimesHeatmap
                    series={series.heatmapSeries}
                    onSquareClick={(seriesIndex, dataPointIndex) =>
                      navigate(
                        makeCreatePostPath(
                          currentSubreddit,
                          dayOfWeekMappingToSeriesSunday[seriesIndex]!,
                          dataPointIndex,
                          0
                        )
                      )
                    }
                  />
                </TabPanel>
                <TabPanel px="0">
                  <BestHoursBarChart series={series.hourlyColumnSeries} />
                </TabPanel>
                <TabPanel px="0">
                  <BestDaysPieChart
                    series={series.dailyPieSeries}
                    subredditName={currentSubreddit}
                  />
                </TabPanel>
              </TabPanels>
            </Tabs>
          </Card>
        </Stack>
        <Stack>
          <Heading fontWeight={"medium"} fontSize={"2xl"}>
            Overall best times to post on r/{currentSubreddit}:
          </Heading>
          <Grid
            templateColumns={{ base: "1fr 1fr 1fr", lg: "1fr 1fr 1fr 1fr 1fr" }}
            gap={5}
          >
            {series.bestTimesSeries?.splice(5).map((bestTime, index) => {
              return (
                <GridItem key={index}>
                  <BestDateCard
                    subreddit={currentSubreddit}
                    rank={index + 1}
                    bestTime={bestTime}
                    use24HourTime={settings.use_24_hour_time}
                    onClick={() =>
                      navigate(
                        makeCreatePostPath(
                          currentSubreddit,
                          bestTime.day,
                          bestTime.hour,
                          bestTime.minute
                        )
                      )
                    }
                  />
                </GridItem>
              );
            })}
          </Grid>
        </Stack>
        <Stack spacing={6} direction={{ base: "column", xl: "row" }}>
          <Stack flex={2}>
            <Heading fontWeight={"medium"} fontSize={"2xl"}>
              Most frequent title words in top posts for r/{subredditName}:
            </Heading>
            <Card flex={1}>
              <WordFrequencyChart
                data={subredditStatisticsResponse.title.words}
                total={subredditStatisticsResponse.title.total}
              />
            </Card>
          </Stack>
          <Stack flex={1}>
            <Heading fontWeight={"medium"} fontSize={"2xl"}>
              Top phrases on r/{currentSubreddit}:
            </Heading>
            <Card flex={1}>
              <Tabs>
                <TabList>
                  <Tab>2 Words</Tab>
                  <Tab>3 Words</Tab>
                  <Tab>4 Words</Tab>
                  <Tab>5 Words</Tab>
                </TabList>
                <TabPanels>
                  <TabPanel px="0">
                    <NGramTable
                      data={subredditStatisticsResponse.title.phrases[2]}
                    />
                  </TabPanel>
                  <TabPanel px="0">
                    <NGramTable
                      data={subredditStatisticsResponse.title.phrases[3]}
                    />
                  </TabPanel>
                  <TabPanel px="0">
                    <NGramTable
                      data={subredditStatisticsResponse.title.phrases[4]}
                    />
                  </TabPanel>
                  <TabPanel px="0">
                    <NGramTable
                      data={subredditStatisticsResponse.title.phrases[5]}
                    />
                  </TabPanel>
                </TabPanels>
              </Tabs>
            </Card>
          </Stack>
        </Stack>
        <Stack spacing={6} direction={{ base: "column", xl: "row" }}>
          <Stack flex={1}>
            <Heading fontWeight={"medium"} fontSize={"2xl"}>
              Top creators on r/{currentSubreddit}:
            </Heading>
            <Card flex={1}>
              <Tabs>
                <TabList>
                  <Tab>Highest Scoring</Tab>
                  <Tab>Most Frequent</Tab>
                </TabList>
                <TabPanels>
                  <TabPanel px="0">
                    <TopScoringCreators
                      rows={subredditStatisticsResponse.creator.highest_scoring}
                    />
                  </TabPanel>
                  <TabPanel px="0">
                    <MostConsistentCreators
                      rows={subredditStatisticsResponse.creator.most_consistent}
                    />
                  </TabPanel>
                </TabPanels>
              </Tabs>
            </Card>
          </Stack>
          <Stack flex={1}>
            <Heading fontWeight={"medium"} fontSize={"2xl"}>
              Top post titles on r/{subredditName}:
            </Heading>
            <TopTitlesTable
              variant="subreddit"
              data={subredditContentResponse.data}
              flex={1}
            />
          </Stack>
        </Stack>
      </>
    );
  } else {
    content = null;
  }

  const subredditIsInvalid =
    subredditStatisticsResponse !== undefined &&
    subredditStatisticsResponse.status === "failed";

  return (
    <Container maxW={"8xl"}>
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
        showNsfw={settings.show_nsfw_in_autocomplete ?? true}
      />
      {(subredditStatisticsResponse === undefined ||
        subredditStatisticsResponse.status === "pending") && (
        <IndexLoader
          reload={loadSubredditData}
          subredditName={currentSubreddit}
          firstTime={subredditStatisticsResponse?.status === "pending"}
        />
      )}
      {subredditStatisticsResponse?.status === "ready" && <Box>{content}</Box>}
    </Container>
  );
}

function makeCreatePostPath(
  subreddit: string,
  dayOfWeek: number,
  hour: number,
  minute: number
) {
  return `${Paths.CreatePost}?subreddit=${subreddit}&dayOfWeek=${dayOfWeek}&hour=${hour}&minutes=${minute}`;
}

// TODO: Need one for Monday as first day of the week
const dayOfWeekMappingToSeriesSunday: Record<number, number> = {
  0: 5,
  1: 4,
  2: 3,
  3: 2,
  4: 1,
  5: 0,
  6: 6,
};
