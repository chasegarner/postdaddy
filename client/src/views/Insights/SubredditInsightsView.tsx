import {
  Box,
  Container,
  Grid,
  GridItem,
  Heading,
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
  GetSubredditInsightsSuccessResponse,
  getSubredditMedia,
  GetSubredditMediaResponse,
  GetSubredditMediaSuccessResponse,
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
  const [searchParams, setSearchParams] = useSearchParams();

  React.useEffect(() => {
    if (searchParams.get("name") === null) {
      searchParams.set("name", getLastSubreddit());
      setSearchParams(searchParams);
    }
  });

  const subredditName = searchParams.get("name");
  if (!subredditName) {
    return null;
  }

  return (
    <_SubredditInsightsView
      subredditName={subredditName}
      setSubredditName={(newSubredditName) => {
        searchParams.set("name", newSubredditName);
        setSearchParams(searchParams);
      }}
    />
  );
}

interface InnerProps {
  subredditName: string;
  setSubredditName: (subredditName: string) => void;
}

function _SubredditInsightsView(props: InnerProps) {
  const appContext = useApplicationContext();
  const settings = appContext.user.settings;

  const { subredditName, setSubredditName } = props;

  React.useEffect(() => {
    setSubredditStatisticsResponse(undefined);
    setSubredditContentResponse(undefined);
    loadSubredditData();
  }, [subredditName]);

  const [subredditStatisticsResponse, setSubredditStatisticsResponse] =
    React.useState<GetSubredditInsightsResponse | undefined>();
  const [subredditContentResponse, setSubredditContentResponse] =
    React.useState<GetSubredditMediaResponse | undefined>();

  React.useEffect(() => {
    setPageTitle(
      subredditStatisticsResponse
        ? `Insights: r/${subredditName}`
        : "Subreddit Insights"
    );
  }, [subredditStatisticsResponse]);

  async function loadSubredditData() {
    const subredditData = getSubredditData(subredditName);
    const subredditMedia = getSubredditMedia(subredditName, "year", 0, 20);

    const [subredditDataResults, subredditMediaResults] = await Promise.all([
      subredditData,
      subredditMedia,
    ]);

    const [success, response] = subredditDataResults;
    if (success) {
      setSubredditStatisticsResponse(response);
      if (response.status === "ready") {
        setLastSubreddit(subredditName);
      }
    }

    const [mediaSuccess, mediaResponse] = subredditMediaResults;
    if (mediaSuccess) {
      setSubredditContentResponse(mediaResponse);
    }
  }

  const subredditIsInvalid =
    subredditStatisticsResponse !== undefined &&
    subredditStatisticsResponse.status === "failed";

  return (
    <Container maxW={"8xl"}>
      <SubredditSelectionInput
        initialValue={subredditName}
        onSubmit={(newValue) => {
          setSubredditName(newValue);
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
        showNsfw={settings.show_nsfw_in_autocomplete}
      />
      {(subredditStatisticsResponse === undefined ||
        subredditStatisticsResponse.status === "pending") && (
        <IndexLoader
          reload={loadSubredditData}
          subredditName={subredditName}
          firstTime={subredditStatisticsResponse?.status === "pending"}
        />
      )}
      {subredditStatisticsResponse?.status === "ready" &&
        subredditContentResponse?.status === "ready" && (
          <InsightsView
            subredditName={subredditName}
            series={generateSeries(
              subredditStatisticsResponse.time.data,
              subredditStatisticsResponse.time.best,
              settings.timezone ?? undefined,
              settings.use_24_hour_time
            )}
            subredditStats={subredditStatisticsResponse}
            subredditContent={subredditContentResponse}
          />
        )}
    </Container>
  );
}

interface InsightsViewProps {
  subredditName: string;
  series: ReturnType<typeof generateSeries>;
  subredditStats: GetSubredditInsightsSuccessResponse;
  subredditContent: GetSubredditMediaSuccessResponse;
}

function InsightsView(props: InsightsViewProps) {
  const navigate = useNavigate();
  const settings = useApplicationContext().user.settings;
  const { subredditName, series, subredditStats, subredditContent } = props;

  return (
    <>
      <Stack>
        <Heading fontWeight={"medium"} fontSize={"2xl"}>
          Best times to post on r/{subredditName}:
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
                        subredditName,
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
                  subredditName={subredditName}
                />
              </TabPanel>
            </TabPanels>
          </Tabs>
        </Card>
      </Stack>
      <Stack>
        <Heading fontWeight={"medium"} fontSize={"2xl"}>
          Overall best times to post on r/{subredditName}:
        </Heading>
        <Grid
          templateColumns={{ base: "1fr 1fr 1fr", lg: "1fr 1fr 1fr 1fr 1fr" }}
          gap={5}
        >
          {series.bestTimesSeries?.splice(5).map((bestTime, index) => {
            return (
              <GridItem key={index}>
                <BestDateCard
                  subreddit={subredditName}
                  rank={index + 1}
                  bestTime={bestTime}
                  use24HourTime={settings.use_24_hour_time}
                  onClick={() =>
                    navigate(
                      makeCreatePostPath(
                        subredditName,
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
              data={subredditStats.title.words}
              total={subredditStats.title.total}
            />
          </Card>
        </Stack>
        <Stack flex={1}>
          <Heading fontWeight={"medium"} fontSize={"2xl"}>
            Top phrases on r/{subredditName}:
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
                  <NGramTable data={subredditStats.title.phrases[2]} />
                </TabPanel>
                <TabPanel px="0">
                  <NGramTable data={subredditStats.title.phrases[3]} />
                </TabPanel>
                <TabPanel px="0">
                  <NGramTable data={subredditStats.title.phrases[4]} />
                </TabPanel>
                <TabPanel px="0">
                  <NGramTable data={subredditStats.title.phrases[5]} />
                </TabPanel>
              </TabPanels>
            </Tabs>
          </Card>
        </Stack>
      </Stack>
      <Stack spacing={6} direction={{ base: "column", xl: "row" }}>
        <Stack flex={1}>
          <Heading fontWeight={"medium"} fontSize={"2xl"}>
            Top creators on r/{subredditName}:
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
                    rows={subredditStats.creator.highest_scoring}
                  />
                </TabPanel>
                <TabPanel px="0">
                  <MostConsistentCreators
                    rows={subredditStats.creator.most_consistent}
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
            data={subredditContent.data}
            flex={1}
          />
        </Stack>
      </Stack>
    </>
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
