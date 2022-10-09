import { useColorMode } from "@chakra-ui/react";
import { ApexOptions } from "apexcharts";
import React from "react";
import ReactApexChart from "react-apexcharts";

interface Props {
  subredditName: string;
  series: {
    Monday: number;
    Tuesday: number;
    Wednesday: number;
    Thursday: number;
    Friday: number;
    Saturday: number;
    Sunday: number;
  };
}

export function BestDaysPieChart(props: Props) {
  const { colorMode, toggleColorMode } = useColorMode();

  const theme: ApexTheme = {
    mode: colorMode === "dark" ? "dark" : "light",
  };

  const series = [
    props.series.Monday,
    props.series.Tuesday,
    props.series.Wednesday,
    props.series.Thursday,
    props.series.Friday,
    props.series.Saturday,
    props.series.Sunday,
  ];
  const options: ApexOptions = {
    chart: {
      width: "100%",
      type: "pie",
      background: "rgba(0, 0, 0, 0.0)",
    },
    labels: [
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ],
    plotOptions: {
      pie: {
        dataLabels: {
          offset: -5,
        },
      },
    },
    dataLabels: {
      // @ts-ignore
      formatter(val: number, opts: any) {
        const name = opts.w.globals.labels[opts.seriesIndex];
        return [name, val.toFixed(1) + "%"];
      },
    },
    theme,
    legend: {
      show: false,
    },
  };
  return (
    <ReactApexChart options={options} series={series} type="pie" height={350} />
  );
}
