import React from "react";
import { ApexOptions } from "apexcharts";
import { WordFrequency } from "../../../model/insights";
import ReactApexChart from "react-apexcharts";
import { useColorMode } from "@chakra-ui/react";

interface Props {
  data: WordFrequency[];
  total: number;
}

export function WordFrequencyChart(props: Props) {
  const { colorMode, toggleColorMode } = useColorMode();

  const theme: ApexTheme = {
    mode: colorMode === "dark" ? "dark" : "light",
  };
  const series = [
    {
      data: props.data
        .slice(0, 20)
        .map((item) => Math.round((item.frequency / props.total) * 100)),
    },
  ];
  const options: ApexOptions = {
    chart: {
      type: "bar",
      background: "rgba(0, 0, 0, 0.0)",
      toolbar: {
        show: false,
      },
      height: "100%",
    },
    plotOptions: {
      bar: {
        borderRadius: 4,
        horizontal: true,
      },
    },
    dataLabels: {
      enabled: false,
    },
    theme,
    xaxis: {
      categories: props.data.slice(0, 20).map((item) => item.word),
    },
    tooltip: {
      y: {
        title: {
          formatter: function () {
            return "";
          },
        },
      },
    },
  };

  return (
    <ReactApexChart
      options={options}
      series={series}
      type="bar"
      height="100%"
    />
  );
}
