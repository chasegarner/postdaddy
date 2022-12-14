import React from "react";
import RPTable, { Column } from "../../../components/RPTable";
import { PhraseData } from "../../../api/subreddits";
import { Text } from "@chakra-ui/react";

interface Props {
  data: PhraseData[];
}

export function NGramTable(props: Props) {
  const columns: Column<PhraseData>[] = [
    // {
    //   header: "#",
    //   transformer: (row, index) => `${index}`,
    //   maxWidth: "md",
    //   whiteSpace: "normal",
    // },
    {
      header: "Phrase",
      transformer: (row) => row.phrase,
    },
    {
      header: "Count",
      transformer: (row) => (row.count !== 0 ? `${row.count}` : <Text> </Text>),
    },
  ];

  const emptyData: PhraseData = {
    phrase: "",
    count: 0,
  };

  // const data = padArray(props.data, 10, emptyData)

  return (
    <RPTable
      columns={columns}
      rows={props.data}
      keyGetter={(row) => row.phrase}
      tableProps={{ maxWidth: "10%", whiteSpace: "normal" }}
    ></RPTable>
  );
}

function padArray(array: PhraseData[], length: number, fill: PhraseData) {
  return length > array.length
    ? array.concat(Array(length - array.length).fill(fill))
    : array;
}
