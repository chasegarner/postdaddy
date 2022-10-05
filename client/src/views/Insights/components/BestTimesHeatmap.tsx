import React from "react";
import { ApexOptions } from "apexcharts";
import ReactApexChart from "react-apexcharts";

interface Props {
  series: ApexAxisChartSeries;
}

export function BestTimesHeatmap(props: Props) {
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

  return (
    <ReactApexChart
      options={options}
      series={props.series}
      type="heatmap"
      height={350}
    />
  );
}
