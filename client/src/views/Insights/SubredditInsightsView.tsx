import {
  Box,
  Container,
  Divider,
  Flex,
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
import { setPageTitle } from "../../utilities/title";

function getLastSubreddit() {
  return localStorage.getItem("last-analyzed-subreddit") ?? "AskReddit";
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
    // eslint-disable-next-line react/jsx-pascal-case -- Prefixed with an underscore as a wrapper class
    <_SubredditInsightsView
      setSubredditName={(newSubredditName) => {
        searchParams.set("name", newSubredditName);
        setSearchParams(searchParams);
      }}
      subredditName={subredditName}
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

  const displayName =
    insightsData.status === "ready"
      ? insightsData.attributes.attributes.display_name
      : subredditName;

  return (
    <>
      <Box
        backgroundColor="bg-canvas"
        boxShadow={shadow}
        position="sticky"
        top={isDesktop ? 0 : "64px"}
        zIndex={1}
      >
        <Container py={6} maxW="8xl" flex={1}>
          <LocalStateSubredditSelectionInput
            loading={insightsData.status === "pending"}
            setSubredditName={setSubredditName}
            subredditName={subredditName}
          />
        </Container>
      </Box>
      <Container maxW="8xl" mb="12" mt="6">
        {insightsData.status === "pending" && (
          <IndexLoader
            firstTime={insightsData.firstTime}
            reload={insightsData.reload}
            subredditName={displayName}
          />
        )}
        {insightsData.status === "ready" && (
          <InsightsView
            series={generateSeries(
              insightsData.statistics.time.data,
              insightsData.statistics.time.best,
              settings.timezone ?? undefined,
              settings.use_24_hour_time,
              settings.first_day,
            )}
            subredditAttributes={insightsData.attributes}
            subredditContent={insightsData.content}
            subredditName={displayName}
            subredditStats={insightsData.statistics}
          />
        )}
        {insightsData.status === "failed" && (
          <>
            {insightsData.reason === "banned" && (
              <BannedView subredditName={displayName} />
            )}
            {insightsData.reason === "no_exist" && (
              <NoExistView subredditName={displayName} />
            )}
            {insightsData.reason === "other" && (
              <OtherErrorView subredditName={displayName} />
            )}
            {insightsData.reason === "private" && (
              <PrivateView subredditName={displayName} />
            )}
            {insightsData.reason === "quarantined" && (
              <QuarantinedView subredditName={displayName} />
            )}
            {insightsData.reason === "reddit_error" && (
              <Text>Reddit is down.</Text>
            )}
            {insightsData.reason === "application" && (
              <ApiErrorView subredditName={displayName} />
            )}
          </>
        )}
        {insightsData.status === "timed-out" && (
          <TimedOutView subredditName={displayName} />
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
    <Stack spacing="6">
      <BasicSubredditInfoCard attributes={subredditAttributes.attributes} />
      <Stack spacing={0}>
        <SectionHeading fontSize="2xl" fontWeight="medium">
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
                    series={series.heatmapSeries}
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
        <SectionHeading fontSize="2xl" fontWeight="medium">
          Overall best times to post on r/{subredditName}:
        </SectionHeading>
        <Grid
          gap={5}
          templateColumns={{
            base: "1fr",
            md: "1fr 1fr 1fr",
            lg: "1fr 1fr 1fr 1fr 1fr",
          }}
        >
          {series.bestTimesSeries?.slice(0, 5).map((bestTime, index) => (
            <GridItem
              key={`${bestTime.day}-${bestTime.hour}-${bestTime.minute}`}
            >
              <BestDateCard
                bestTime={bestTime}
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
                rank={index + 1}
                subreddit={subredditName}
                use24HourTime={settings.use_24_hour_time}
              />
            </GridItem>
          ))}
        </Grid>
      </Stack>
      <Stack direction={{ base: "column", xl: "row" }} spacing={6}>
        <Stack flex={2} spacing={0}>
          <SectionHeading fontSize="2xl" fontWeight="medium">
            Most frequent title words in top posts for r/{subredditName}:
          </SectionHeading>
          <Card flex={1}>
            <WordFrequencyChart
              data={subredditStats.title.words}
              total={subredditStats.title.total}
            />
          </Card>
        </Stack>
        <Stack flex={1} spacing={0}>
          <SectionHeading fontSize="2xl" fontWeight="medium">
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
                <TabPanel px="0" width="100%">
                  <NGramTable
                    phraseLength={2}
                    data={subredditStats.title.phrases[2]}
                  />
                </TabPanel>
                <TabPanel px="0">
                  <NGramTable
                    phraseLength={3}
                    data={subredditStats.title.phrases[3]}
                  />
                </TabPanel>
                <TabPanel px="0">
                  <NGramTable
                    phraseLength={4}
                    data={subredditStats.title.phrases[4]}
                  />
                </TabPanel>
                <TabPanel px="0">
                  <NGramTable
                    phraseLength={5}
                    data={subredditStats.title.phrases[5]}
                  />
                </TabPanel>
              </TabPanels>
            </Tabs>
          </Card>
        </Stack>
      </Stack>
      <Stack direction={{ base: "column", xl: "row" }} spacing={6}>
        <Stack flex={1} spacing={0}>
          <SectionHeading fontSize="2xl" fontWeight="medium">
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
        <Stack flex={1} spacing={0}>
          <SectionHeading fontSize="2xl" fontWeight="medium">
            Top post titles on r/{subredditName}:
          </SectionHeading>
          <Card flex={1}>
            <TopTitlesTable
              data={subredditContent.data}
              flex={1}
              variant="subreddit"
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
      buttonLabel="Analyze Subreddit"
      inputDisplayPrefix="r/"
      isLoading={props.loading}
      onChange={(value) => setIntermediateSubredditValue(value)}
      onSubmit={(newValue) => {
        props.setSubredditName(newValue);
      }}
      onKeyDown={(keyName) => {
        if (keyName === "Enter") {
          props.setSubredditName(intermediateSubredditValue);
        }
      }}
      showNsfw={settings.show_nsfw_in_autocomplete}
      size={{ base: "md", "2xl": "lg" }}
      value={intermediateSubredditValue}
    />
  );
}

function SectionHeading(props: HeadingProps) {
  return <Heading lineHeight="normal" mb="5" {...props} />;
}
