import {
  Button,
  Center,
  Divider,
  Flex,
  FormControl,
  FormErrorMessage,
  Grid,
  GridItem,
  Heading,
  Input,
  InputGroup,
  InputLeftAddon,
  Spinner,
  useBreakpointValue,
  useInterval,
} from "@chakra-ui/react";
import { ApexOptions } from "apexcharts";
import React from "react";
import ReactApexChart from "react-apexcharts";
import { useSearchParams } from "react-router-dom";
import {
  getSubredditTimes,
  GetSubredditTimesResponse,
} from "../../api/subreddits";
import { useUserInfo } from "../../context/UserInfoContext";
import { HeadingGroup } from "../UserSettings/HeadingGroup";

function getLastSubreddit() {
  return localStorage.getItem("last-analyzed-subreddit") ?? "mildlyinteresting";
}

function setLastSubreddit(name: string) {
  localStorage.setItem("last-analyzed-subreddit", name);
}

export function SubredditAnalysisView() {
  const userInfo = useUserInfo();
  const settings = userInfo.state.userInfo.settings;
  const [searchParams, setSearchParams] = useSearchParams();

  React.useEffect(() => {
    if (searchParams.get("name") === null) {
      const lastSubreddit = getLastSubreddit();
      setSearchParams({ name: lastSubreddit }, { replace: true });
      setFormSubredditValue(lastSubreddit);
    }
    setSubredditStatisticsResponse(undefined);
    loadHeatmapData();
  }, [searchParams]);

  const currentSubreddit = searchParams.get("name") ?? getLastSubreddit();

  const [formSubredditValue, setFormSubredditValue] =
    React.useState(currentSubreddit);
  const [subredditStatisticsResponse, setSubredditStatisticsResponse] =
    React.useState<GetSubredditTimesResponse | undefined>();

  async function loadHeatmapData() {
    const subredditToLoad = searchParams.get("name");
    if (!subredditToLoad) {
      return;
    }
    const [success, response] = await getSubredditTimes(subredditToLoad);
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
                      { name: formSubredditValue },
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
                setSearchParams({ name: formSubredditValue }, { replace: true })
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
      {subredditStatisticsResponse !== undefined &&
        subredditStatisticsResponse.status === "ready" && (
          <BestTimesHeatmap
            utcHeatmapData={subredditStatisticsResponse.data}
            use24HourTime={settings.use_24_hour_time}
            userTimezone={settings.timezone}
            subredditName={currentSubreddit}
          />
        )}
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
  subredditName: string;
  utcHeatmapData: number[];
  userTimezone: string | null;
  use24HourTime: boolean;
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

  const series = generateSeries(
    props.utcHeatmapData,
    props.userTimezone,
    props.use24HourTime
  );

  return (
    <>
      <Heading fontWeight={"medium"} fontSize={"2xl"}>
        Best time to post on r/{props.subredditName} by day and hour:
      </Heading>
      <ReactApexChart
        options={options}
        series={series}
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

  return dataDays.map((data, index) => {
    return {
      name: days[index],
      data: tagData(data),
    };
  });
}

function tagData(data: number[]) {
  const seriesData = [];
  const labels = [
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
  for (let i = 0; i < labels.length; ++i) {
    seriesData.push({
      x: labels[i] ?? "",
      y: data[i] ?? 0,
    });
  }
  return seriesData;
}

function random(range: Range) {
  return Math.round(Math.random() * (range.max - range.min) + range.min);
}
