import React from "react";
import RPTable, { Column } from "../../../components/RPTable";
import { PhraseData } from "../../../api/subreddits";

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
      transformer: (row) => `${row.count}`,
    },
  ];
  return (
    <RPTable
      columns={columns}
      rows={props.data}
      keyGetter={(row) => row.phrase}
      tableProps={{ maxWidth: "10%", whiteSpace: "normal" }}
    ></RPTable>
  );
}
