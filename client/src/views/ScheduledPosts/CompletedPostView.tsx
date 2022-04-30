import React from "react";
import ScheduledTableView from "./ScheduledTableView";
import { useNavigate } from "react-router-dom";
import { BaseView } from "./BaseView";

export function CompletedPostView() {
  const navigate = useNavigate();
  return (
    <BaseView
      title="Completed Posts"
      description="See your victories here..."
      status="completed" // TODO?
      viewMode="list"
    >
      {(rows, promptDeleteRow) => (
        <ScheduledTableView rows={rows}></ScheduledTableView>
      )}
    </BaseView>
  );
}
