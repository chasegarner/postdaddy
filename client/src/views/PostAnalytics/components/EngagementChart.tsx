import { Box, Flex, useColorMode } from "@chakra-ui/react";
import { ApexOptions } from "apexcharts";
import React from "react";
import ReactApexChart from "react-apexcharts";
import { BaseAnalytics } from "../../../api/analytics";
import { DateRange, getSimpleDatesInRange } from "../../../utilities/date";
import { useIsDesktop } from "../../../hooks/desktop";

interface Props {
  dateRange: DateRange;
  timezone: string | undefined;
  dailyData: Record<string, BaseAnalytics>;
}

export function EnagagementChart(props: Props) {
  const isDesktop = useIsDesktop();
  const { colorMode } = useColorMode();
  const { dateRange, timezone, dailyData } = props;

  const seriesData = buildDailySeries(dateRange, dailyData, timezone);

  const theme: ApexTheme = {
    mode: colorMode === "dark" ? "dark" : "light",
  };

  const series = [
    {
      name: "Comments",
      data: seriesData.comments,
      type: "line",
    },
    {
      name: "Scores",
      data: seriesData.scores,
      type: "line",
    },
    {
      name: "Post Volume",
      // Workaround for ApexCharts bug where all 0 values will encounter errors
      data: seriesData.posts.every((value) => value === 0)
        ? []
        : seriesData.posts,
      type: "column",
    },
  ];

  const options: ApexOptions = {
    chart: {
      type: "line",
      toolbar: {
        show: false,
      },
      background: "rgba(0, 0, 0, 0.0)",
      zoom: {
        enabled: false,
      },
    },
    dataLabels: {
      enabled: false,
    },
    stroke: {
      curve: "straight",
    },
    grid: {
      row: {
        colors: ["#f3f3f3", "transparent"], // takes an array which will be repeated on columns
        opacity: 0.5,
      },
    },
    markers: {
      size: 5,
      hover: {
        size: 6,
      },
    },
    theme,
    xaxis: {
      categories: seriesData.labels,
    },
    yaxis: [
      {
        seriesName: "Comments",
      },
      {
        seriesName: "Comments",
        show: false,
      },
      {
        opposite: true,
        title: {
          text: "Posts Scheduled",
        },
        seriesName: "Post Volume",
      },
    ],
  };

  return (
    <Box overflowX={isDesktop ? undefined : "scroll"}>
      <ReactApexChart
        height={400}
        options={options}
        series={series}
        type="line"
        width={
          isDesktop
            ? "100%"
            : Math.max(window.innerWidth - 80, seriesData.posts.length * 50)
        }
      />
    </Box>
  );
}

function buildDailySeries(
  dateRange: DateRange,
  data: Record<string, BaseAnalytics>,
  timezone: string | undefined,
) {
  const dates = getSimpleDatesInRange(dateRange, timezone);

  const comments = dates.map((dateLabel) => data[dateLabel]?.comments ?? 0);
  const scores = dates.map((dateLabel) => data[dateLabel]?.score ?? 0);
  const posts = dates.map((dateLabel) => data[dateLabel]?.posts ?? 0);

  return {
    labels: dates,
    comments,
    scores,
    posts,
  };
}
