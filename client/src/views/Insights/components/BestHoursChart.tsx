import React from "react";
import { useColorMode } from "@chakra-ui/react";
import { ApexOptions } from "apexcharts";
import { getHourLabels } from "../series";
import ReactApexChart from "react-apexcharts";

interface Props {
  series: number[];
  use24HourTime: boolean;
}

export function BestHoursBarChart(props: Props) {
  const { colorMode, toggleColorMode } = useColorMode();

  const theme: ApexTheme = {
    mode: colorMode === "dark" ? "dark" : "light",
  };

  const series = [
    {
      data: props.series,
    },
  ];
  const options: ApexOptions = {
    chart: {
      type: "bar",
      background: "rgba(0, 0, 0, 0.0)",
      toolbar: {
        show: false,
      },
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
      categories: getHourLabels(props.use24HourTime),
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
    <>
      <ReactApexChart
        options={options}
        series={series}
        type="bar"
        height={25 * props.series.length}
      />
    </>
  );
}
