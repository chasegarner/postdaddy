import * as React from "react";
import { PostRow } from "../../model/posts";
import { TableWrapper } from "./TableWrapper";
import { PostTable, SortOrder } from "./PostTable";
import { AlternativeTableContent } from "./AlternativeTableContent";

interface Props {
  rows: PostRow[] | undefined;
  dateSortOrder: SortOrder;
  onDateSortClick?: () => void;
  onDeleteClick?: (post: PostRow) => void;
  onEditClick?: (post: PostRow) => void;
  isPast: boolean;
}

export const ScheduledTableView = (props: Props) => {
  const errorTitle = props.isPast
    ? "No post history..."
    : "No posts scheduled...";
  const errorMessage = "For the current filters at least.";
  const errorButtonText = props.isPast
    ? "Create new post..."
    : "Add one here...";
  return (
    <TableWrapper>
      <PostTable
        dateMode="date"
        onDateSortClick={props.onDateSortClick}
        dateSortOrder={props.dateSortOrder}
        showPreview={true}
        onDeleteClick={props.onDeleteClick}
        onEditClick={props.onEditClick}
        posts={props.rows}
        alternateContent={
          <AlternativeTableContent
            errorTitle={errorTitle}
            errorMessage={errorMessage}
            errorButtonText={errorButtonText}
          />
        }
        condensed={false}
      ></PostTable>
    </TableWrapper>
  );
};

export default ScheduledTableView;
