import React from "react";
import { ApexOptions } from "apexcharts";
import { WordFrequency } from "../../../model/insights";
import ReactApexChart from "react-apexcharts";

interface Props {
  data: WordFrequency[];
  total: number;
}

export function WordFrequencyChart(props: Props) {
  const series = [
    {
      data: props.data.map((item) =>
        Math.round((item.frequency / props.total) * 100)
      ),
    },
  ];
  const options: ApexOptions = {
    chart: {
      type: "bar",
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
    xaxis: {
      categories: props.data.map((item) => item.word),
    },
  };

  return <ReactApexChart options={options} series={series} type="bar" />;
}
