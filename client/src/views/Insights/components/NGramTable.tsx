import React from "react";
import RpTable, { Column } from "../../../components/BaseTable";
import { PhraseData } from "../../../api/subreddits";
import { Stack, Text } from "@chakra-ui/react";
import { useIsDesktop } from "../../../hooks/desktop";

interface Props {
  data: PhraseData[];
}

export function NGramTable(props: Props) {
  const isDesktop = useIsDesktop();

  const columns: Column<PhraseData>[] = isDesktop
    ? [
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
          transformer: (row) =>
            row.count === 0 ? <Text> </Text> : `${row.count.toLocaleString()}`,
        },
      ]
    : [
        {
          header: "Phrase (Count)",
          transformer: (row) => (
            <Stack>
              <Text>{row.phrase}</Text>
              <Text fontSize="xs">{row.count.toLocaleString()}</Text>
            </Stack>
          ),
        },
      ];

  const emptyData: PhraseData = {
    phrase: "",
    count: 0,
  };

  // const data = padArray(props.data, 10, emptyData)

  return (
    <RpTable
      columns={columns}
      keyGetter={(row) => row.phrase}
      rows={props.data}
      tableProps={{ whiteSpace: "normal" }}
    />
  );
}
