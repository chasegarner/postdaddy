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

  const labelToSeries = [
    { label: "Monday", value: props.series.Monday },
    { label: "Tuesday", value: props.series.Tuesday },
    { label: "Wednesday", value: props.series.Wednesday },
    { label: "Thursday", value: props.series.Thursday },
    { label: "Friday", value: props.series.Friday },
    { label: "Saturday", value: props.series.Saturday },
    { label: "Sunday", value: props.series.Sunday },
  ];
  labelToSeries.sort((a, b) => a.value - b.value);
  const options: ApexOptions = {
    chart: {
      width: "100%",
      type: "pie",
      background: "rgba(0, 0, 0, 0.0)",
    },
    labels: labelToSeries.map((item) => item.label),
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
        return [name, `${val.toFixed(1)}%`];
      },
    },
    theme,
    legend: {
      show: false,
    },
  };
  return (
    <ReactApexChart
      height={350}
      options={options}
      series={labelToSeries.map((item) => item.value)}
      type="pie"
    />
  );
}
