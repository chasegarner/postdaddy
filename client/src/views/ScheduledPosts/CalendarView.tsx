import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { BaseView } from "./NewBaseView";
import { Button, ButtonGroup } from "@chakra-ui/react";
import { RiAddFill, RiArrowRightDownLine } from "react-icons/ri";
import { Paths } from "../../routes";
import { CalendarMainView } from "./CalendarMainView";

export function CalendarView() {
  const navigate = useNavigate();
  return (
    <BaseView
      title="Calendar"
      description="See your scheduled posts."
      status={undefined}
      viewMode="calendar"
      initialSortOrder="ascending"
      headerContent={
        <ButtonGroup size="sm">
          {/* <Button
            variant="outline"
            iconSpacing="1"
            leftIcon={<RiArrowRightDownLine fontSize="1.25em" />}
          >
            Import from CSV
          </Button> */}
          <Button
            as={Link}
            to={Paths.CreatePost + "?returnTo=calendar"}
            colorScheme={"blue"}
            iconSpacing="1"
            leftIcon={<RiAddFill fontSize="1.25em" />}
          >
            {"New Post"}
          </Button>
        </ButtonGroup>
      }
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
          onDeleteClick={(row) => {
            promptDeleteRow(row);
          }}
          updateDateRange={updateDateRange}
        />
      )}
    </BaseView>
  );
}
