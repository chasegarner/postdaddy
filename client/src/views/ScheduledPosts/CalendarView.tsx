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

  const [currentMonth, _setCurrentMonth] = React.useState<DateTime>(
    DateTime.now().startOf("month").setZone(timezone),
  );

  React.useEffect(() => {
    setPageTitle("Calendar");
  }, []);

  return (
    <BaseView
      dateRangeOptions={{
        mode: "all",
        initialRange: getMonthDateRange(currentMonth, timezone),
        managed: true,
      }}
      initialSortOrder="ascending"
      paginate={false}
      status={undefined}
    >
      {(
        rows,
        sortOrder,
        editPost,
        promptDeleteRow,
        updateDateRange,
        changeSortOrder,
        paginationInfo,
        filtersEnabled,
        clearAllFilters,
      ) => (
        <CalendarMainView
          currentMonth={currentMonth}
          onDeleteClick={(row, index) => {
            promptDeleteRow(row);
          }}
          onEditClick={(row) => {
            if (row.lifecycle !== "completed") {
              navigate(`/posts/edit/${row["id"]}`, {
                replace: false,
              });
            }
          }}
          posts={rows}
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
