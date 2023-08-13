import React from "react";
import { RPTable, Column } from "../../components/RPTable";

type DateMode = "date" | "time" | "none";

interface Props {
  posts?: any[] | "error";
  columns: Column<any>[];
  alternateContent?: React.ReactNode;
}

export function PostTable(props: Props) {
  return (
    <RPTable
      columns={props.columns}
      keyGetter={(row) => row.id}
      loadingRowCount={7}
      rows={props.posts}
      noDataContent={props.alternateContent}
      // TODO: Breaks border radius
      // tableHeadProps={{
      //   bg: useColorModeValue("blue.50", "blue.800"),
      // }}
      tableColumnHeaderProps={{
        whiteSpace: "nowrap",
        scope: "col",
      }}
      tableProps={{
        mb: props.posts?.length == 0 ? 0 : 8,
        fontSize: "sm",
      }}
    />
  );
}
