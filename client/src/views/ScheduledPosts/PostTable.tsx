import React from "react";
import RPTable, { Column } from "../../components/RPTable";
import { PostRow } from "../../model/posts";

type DateMode = "date" | "time" | "none";

interface Props {
  posts?: PostRow[] | "error";
  columns: Column<PostRow>[];
  alternateContent?: React.ReactNode;
}

export function PostTable(props: Props) {
  return (
    <RPTable
      keyGetter={(row) => row.id}
      rows={props.posts}
      columns={props.columns}
      loadingRowCount={7}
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
