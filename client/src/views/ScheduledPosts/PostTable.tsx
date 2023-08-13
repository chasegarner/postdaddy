import React from "react";
import { RPTable, Column } from "../../components/RPTable";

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
      noDataContent={props.alternateContent}
      rows={props.posts}
      tableColumnHeaderProps={{
        whiteSpace: "nowrap",
        scope: "col",
      }}
      tableProps={{
        mb: props.posts?.length === 0 ? 0 : 8,
        fontSize: "sm",
      }}
    />
  );
}
