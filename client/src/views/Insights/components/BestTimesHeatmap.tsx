import React from "react";
import { ApexOptions } from "apexcharts";
import ReactApexChart from "react-apexcharts";
import { useColorMode } from "@chakra-ui/react";

interface Props {
  series: ApexAxisChartSeries;
  onSquareClick?: (seriesIndex: number, dataPointIndex: number) => void;
}

export function BestTimesHeatmap(props: Props) {
  const { colorMode, toggleColorMode } = useColorMode();

  const theme: ApexTheme = {
    mode: colorMode === "dark" ? "dark" : "light",
  };

  const options: ApexOptions = {
    chart: {
      height: 350,
      background: "rgba(0, 0, 0, 0.0)",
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
      events: {
        click: function (event, chartContext, config) {
          props.onSquareClick?.(config.seriesIndex, config.dataPointIndex);
        },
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
    theme,
    tooltip: {},
  };

  return (
    <ReactApexChart
      options={options}
      series={props.series}
      type="heatmap"
      height={350}
    />
  );
}
