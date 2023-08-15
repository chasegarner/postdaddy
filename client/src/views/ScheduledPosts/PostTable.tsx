import React from "react";
import { RpTable, Column } from "../../components/BaseTable";

interface Props {
  posts?: any[] | "error";
  columns: Column<any>[];
  alternateContent?: React.ReactNode;
}

export function PostTable(props: Props) {
  return (
    <RpTable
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
