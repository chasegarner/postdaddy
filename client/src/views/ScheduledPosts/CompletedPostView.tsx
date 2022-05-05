import React from "react";
import ScheduledTableView from "./ScheduledTableView";
import { useNavigate } from "react-router-dom";
import { BaseView } from "./BaseView";

export function CompletedPostView() {
  const navigate = useNavigate();
  return (
    <BaseView
      title="Completed Posts"
      description="See completed posts and their statistics."
      status="completed" // TODO?
      viewMode="list"
    >
      {(
        rows,
        sortOrder,
        promptDeleteRow,
        updateDateRange,
        changeSortOrder,
        paginationInfo
      ) => (
        <ScheduledTableView
          onDateSortClick={changeSortOrder}
          dateSortOrder={sortOrder}
          rows={rows}
          isPast={true}
          paginationInfo={paginationInfo}
        ></ScheduledTableView>
      )}
    </BaseView>
  );
}
