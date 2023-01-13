import React from "react";
import { useNavigate } from "react-router-dom";
import { BaseView } from "./NewBaseView";
import { CalendarMainView } from "./CalendarMainView";
import { DateTime } from "luxon";
import { useDatePreferences } from "../../context/UserInfoContext";
import { getMonthDateRange } from "../../utilities/date";
import { setPageTitle } from "../../utils";

export function CalendarView() {
  const navigate = useNavigate();
  const { timezone } = useDatePreferences();

  let [currentMonth, _setCurrentMonth] = React.useState<DateTime>(
    DateTime.now().startOf("month").setZone(timezone)
  );

  React.useEffect(() => {
    setPageTitle("Calendar");
  }, []);

  return (
    <BaseView
      status={undefined}
      dateRangeOptions={{
        mode: "any",
        initialRange: getMonthDateRange(currentMonth, timezone),
        managed: true,
      }}
      paginate={false}
      initialSortOrder="ascending"
    >
      {(rows, sortOrder, promptDeleteRow, updateDateRange, changeSortOrder) => (
        <CalendarMainView
          posts={rows}
          onEditClick={(row) => {
            if (row.lifecycle !== "completed") {
              navigate(`/posts/edit/${row["id"]}?returnTo=calendar`, {
                replace: false,
              });
            }
          }}
          onDeleteClick={(row, index) => {
            promptDeleteRow(row, index);
          }}
          currentMonth={currentMonth}
          setCurrentMonth={(month: DateTime) => {
            _setCurrentMonth(month);
            updateDateRange(getMonthDateRange(month, timezone));
          }}
          timezone={timezone}
        />
      )}
    </BaseView>
  );
}
