import {
  Box,
  Container,
  Divider,
  Grid,
  GridItem,
  Heading,
  HeadingProps,
  HStack,
  Stack,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  GetSubredditAttributesSuccessResponse,
  GetSubredditInsightsSuccessResponse,
  GetSubredditMediaSuccessResponse,
} from "../../api/subreddits";
import { useApplicationContext } from "../../context/UserInfoContext";
import { BestTimesHeatmap } from "./components/BestTimesHeatmap";
import { WordFrequencyChart } from "./components/WordFrequencyChart";
import { generateSeries } from "./series";
import { TopTitlesTable } from "./components/TopTitlesTable";
import { BestHoursBarChart } from "./components/BestHoursChart";
import { BestDaysPieChart } from "./components/BestDaysChart";
import { SubredditSelectionInput } from "../../components/subreddit/SubredditSelectionInput";
import { Card } from "../../components/Card";
import { NGramTable } from "./components/NGramTable";
import { IndexLoader } from "../../components/IndexLoader";
import { Paths } from "../../routes";
import { setPageTitle } from "../../utils";
import { TopScoringCreators } from "./components/TopScoringCreators";
import { MostConsistentCreators } from "./components/MostConsistentCreators";
import { BestDateCard } from "./components/BestDateCard";
import { useSubredditInsightsData } from "./hooks";
import { BannedView } from "../Access/BannedView";
import { NoExistView } from "../Access/NoExistView";
import { OtherErrorView } from "../Access/OtherErrorView";
import { PrivateView } from "../Access/PrivateView";
import { QuarantinedView } from "../Access/QuarantinedView";
import { BasicSubredditInfoCard } from "./components/BasicSubredditInfoCard";
import { TimedOutView } from "../Access/TimedOutView";
import { ApiErrorView } from "../Access/ApiErrorView";
import { useIsDesktop } from "../../hooks/desktop";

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
  const isDesktop = useIsDesktop();

  const { subredditName, setSubredditName } = props;

  const insightsData = useSubredditInsightsData(subredditName);

  React.useEffect(() => {
    if (insightsData.status === "ready") {
      const displayName = insightsData.attributes.attributes.display_name;
      setLastSubreddit(displayName);
      setPageTitle(`Insights: r/${displayName}`);
    } else {
      setPageTitle("Subreddit Insights");
    }
  }, [insightsData.status]);

  const shadow = useColorModeValue("md", "md-dark");

  return (
    <>
      <Box
        backgroundColor={"bg-canvas"}
        zIndex={1}
        top={isDesktop ? 0 : "64px"}
        position={"sticky"}
        boxShadow={shadow}
      >
        <Box px={0} py={6}>
          <Container maxW={"8xl"}>
            <HStack justify={"space-between"}>
              <HStack flex={1} spacing={"4"}>
                <LocalStateSubredditSelectionInput
                  loading={insightsData.status === "pending"}
                  subredditName={props.subredditName}
                  setSubredditName={props.setSubredditName}
                />
              </HStack>
              <HStack></HStack>
            </HStack>
          </Container>
        </Box>
        <Divider />
      </Box>
      <Container maxW={"8xl"} mt="6" mb="12">
        {insightsData.status === "pending" && (
          <IndexLoader
            reload={insightsData.reload}
            subredditName={subredditName}
            firstTime={insightsData.firstTime}
          />
        )}
        {insightsData.status === "ready" && (
          <InsightsView
            subredditName={subredditName}
            series={generateSeries(
              insightsData.statistics.time.data,
              insightsData.statistics.time.best,
              settings.timezone ?? undefined,
              settings.use_24_hour_time,
              settings.first_day,
            )}
            subredditStats={insightsData.statistics}
            subredditContent={insightsData.content}
            subredditAttributes={insightsData.attributes}
          />
        )}
        {insightsData.status === "failed" && (
          <>
            {insightsData.reason === "banned" && (
              <BannedView subredditName={subredditName} />
            )}
            {insightsData.reason === "no_exist" && (
              <NoExistView subredditName={subredditName} />
            )}
            {insightsData.reason === "other" && (
              <OtherErrorView subredditName={subredditName} />
            )}
            {insightsData.reason === "private" && (
              <PrivateView subredditName={subredditName} />
            )}
            {insightsData.reason === "quarantined" && (
              <QuarantinedView subredditName={subredditName} />
            )}
            {insightsData.reason === "reddit_error" && (
              <Text>Reddit is down.</Text>
            )}
            {insightsData.reason === "application" && (
              <ApiErrorView subredditName={subredditName} />
            )}
          </>
        )}
        {insightsData.status === "timed-out" && (
          <TimedOutView subredditName={subredditName} />
        )}
        {insightsData.status === "unavailable" && (
          <Text>Indexing is unavailable</Text>
        )}
      </Container>
    </>
  );
}

interface InsightsViewProps {
  subredditName: string;
  series: ReturnType<typeof generateSeries>;
  subredditStats: GetSubredditInsightsSuccessResponse;
  subredditContent: GetSubredditMediaSuccessResponse;
  subredditAttributes: GetSubredditAttributesSuccessResponse;
}

function InsightsView(props: InsightsViewProps) {
  const navigate = useNavigate();
  const isDesktop = useIsDesktop();
  const settings = useApplicationContext().user.settings;
  const firstDay = settings.first_day;
  const [tabIndex, setTabIndex] = React.useState(0);
  const {
    subredditName,
    series,
    subredditStats,
    subredditContent,
    subredditAttributes,
  } = props;

  React.useEffect(() => {
    setTabIndex(0);
  }, [isDesktop]);

  return (
    <Stack spacing={"6"}>
      <BasicSubredditInfoCard attributes={subredditAttributes.attributes} />
      <Stack spacing={0}>
        <SectionHeading fontWeight={"medium"} fontSize={"2xl"}>
          Best times to post on r/{subredditName}:
        </SectionHeading>

        <Card>
          <Tabs index={tabIndex} onChange={(index) => setTabIndex(index)}>
            <TabList>
              {isDesktop && <Tab>By Day and Hour</Tab>}
              <Tab>By Hour</Tab>
              <Tab>By Day</Tab>
            </TabList>
            <TabPanels>
              {isDesktop && (
                <TabPanel px="0">
                  <BestTimesHeatmap
                    series={series.heatmapSeries}
                    onSquareClick={(seriesIndex, dataPointIndex) =>
                      navigate(
                        makeCreatePostPath(
                          subredditName,
                          firstDay === "monday"
                            ? dayOfWeekMappingToSeriesMonday[seriesIndex]!
                            : dayOfWeekMappingToSeriesSunday[seriesIndex]!,
                          dataPointIndex,
                          0,
                        ),
                      )
                    }
                  />
                </TabPanel>
              )}
              <TabPanel px="0">
                <BestHoursBarChart
                  series={series.hourlyColumnSeries}
                  use24HourTime={settings.use_24_hour_time}
                />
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
      <Stack spacing={0}>
        <SectionHeading fontWeight={"medium"} fontSize={"2xl"}>
          Overall best times to post on r/{subredditName}:
        </SectionHeading>
        <Grid
          templateColumns={{
            base: "1fr",
            md: "1fr 1fr 1fr",
            lg: "1fr 1fr 1fr 1fr 1fr",
          }}
          gap={5}
        >
          {series.bestTimesSeries?.slice(0, 5).map((bestTime, index) => {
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
                        bestTime.minute,
                      ),
                    )
                  }
                />
              </GridItem>
            );
          })}
        </Grid>
      </Stack>
      <Stack spacing={6} direction={{ base: "column", xl: "row" }}>
        <Stack spacing={0} flex={2}>
          <SectionHeading fontWeight={"medium"} fontSize={"2xl"}>
            Most frequent title words in top posts for r/{subredditName}:
          </SectionHeading>
          <Card flex={1}>
            <WordFrequencyChart
              data={subredditStats.title.words}
              total={subredditStats.title.total}
            />
          </Card>
        </Stack>
        <Stack spacing={0} flex={1}>
          <SectionHeading fontWeight={"medium"} fontSize={"2xl"}>
            Top phrases on r/{subredditName}:
          </SectionHeading>
          <Card flex={1}>
            <Tabs>
              <TabList>
                <Tab>2 Words</Tab>
                <Tab>3 Words</Tab>
                <Tab>4 Words</Tab>
                <Tab>5 Words</Tab>
              </TabList>
              <TabPanels>
                <TabPanel width={"100%"} px="0">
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
        <Stack spacing={0} flex={1}>
          <SectionHeading fontWeight={"medium"} fontSize={"2xl"}>
            Top creators on r/{subredditName}:
          </SectionHeading>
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
        <Stack spacing={0} flex={1}>
          <SectionHeading fontWeight={"medium"} fontSize={"2xl"}>
            Top post titles on r/{subredditName}:
          </SectionHeading>
          <Card p="8" flex={1}>
            <TopTitlesTable
              variant="subreddit"
              data={subredditContent.data}
              flex={1}
            />
          </Card>
        </Stack>
      </Stack>
    </Stack>
  );
}

function makeCreatePostPath(
  subreddit: string,
  dayOfWeek: number,
  hour: number,
  minute: number,
) {
  return `${Paths.CreatePost}?subreddit=${subreddit}&dayOfWeek=${dayOfWeek}&hour=${hour}&minutes=${minute}`;
}

const dayOfWeekMappingToSeriesSunday: Record<number, number> = {
  0: 5,
  1: 4,
  2: 3,
  3: 2,
  4: 1,
  5: 0,
  6: 6,
};

const dayOfWeekMappingToSeriesMonday: Record<number, number> = {
  0: 6,
  1: 4,
  2: 4,
  3: 3,
  4: 2,
  5: 1,
  6: 0,
};

interface LocalStateSubredditSelectionInputProps {
  subredditName: string;
  setSubredditName: (subreddit: string) => void;
  loading: boolean;
}

function LocalStateSubredditSelectionInput(
  props: LocalStateSubredditSelectionInputProps,
) {
  // This is split out as an optimization. The entire component won't have to re-render on the intermediate state change.
  const settings = useApplicationContext().user.settings;

  const [intermediateSubredditValue, setIntermediateSubredditValue] =
    React.useState(props.subredditName);

  React.useEffect(() => {
    setIntermediateSubredditValue(props.subredditName);
  }, [props.subredditName]);

  return (
    <SubredditSelectionInput
      size={{ base: "md", "2xl": "lg" }}
      value={intermediateSubredditValue}
      buttonLabel={"Analyze Subreddit"}
      onChange={(value) => setIntermediateSubredditValue(value)}
      onSubmit={(newValue) => {
        props.setSubredditName(newValue);
      }}
      isLoading={props.loading}
      inputDisplayPrefix={"r/"}
      showNsfw={settings.show_nsfw_in_autocomplete}
    />
  );
}

function SectionHeading(props: HeadingProps) {
  return <Heading lineHeight={"normal"} mb="5" {...props} />;
}
