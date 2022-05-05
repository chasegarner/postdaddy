import React from "react";
import ScheduledTableView from "./ScheduledTableView";
import { Link, useNavigate } from "react-router-dom";
import { BaseView } from "./BaseView";
import { Button, ButtonGroup } from "@chakra-ui/react";
import { RiAddFill, RiArrowRightDownLine } from "react-icons/ri";
import { Paths } from "../../routes";

export function ScheduledPostView() {
  const navigate = useNavigate();
  return (
    <BaseView
      title="Scheduled Posts"
      description="See your scheduled posts."
      status="scheduled"
      viewMode="list"
      headerContent={
        <ButtonGroup size="sm">
          <Button
            variant="outline"
            iconSpacing="1"
            leftIcon={<RiArrowRightDownLine fontSize="1.25em" />}
          >
            Import from CSV
          </Button>
          <Button
            as={Link}
            to={Paths.CreatePost}
            colorScheme={"blue"}
            iconSpacing="1"
            leftIcon={<RiAddFill fontSize="1.25em" />}
          >
            {"New Post"}
          </Button>
        </ButtonGroup>
      }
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
          onEditClick={(row) =>
            navigate(`/edit-post/${row["id"]}`, { replace: false })
          }
          onDeleteClick={(row) => {
            promptDeleteRow(row);
          }}
          isPast={false}
          paginationInfo={paginationInfo}
        />
      )}
    </BaseView>
  );
}
