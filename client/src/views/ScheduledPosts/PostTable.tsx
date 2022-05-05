import { HStack, IconButton } from "@chakra-ui/react";
import React from "react";
import { BsArrowDown } from "react-icons/bs";
import { FiArrowDown, FiArrowUp, FiEdit, FiTrash2 } from "react-icons/fi";
import RPTable, { Column } from "../../components/RPTable";
import { useUserInfo } from "../../context/UserInfoContext";
import { PostRow } from "../../model/posts";
import { PostPreview } from "./PostPreview";

type DateMode = "date" | "time" | "none";
export type SortOrder = "ascending" | "descending";

interface Props {
  posts?: PostRow[];
  showPreview: boolean;
  condensed: boolean;
  dateMode: DateMode;
  onEditClick?: (post: PostRow) => void;
  onDeleteClick?: (post: PostRow) => void;
  dateSortOrder?: SortOrder;
  onDateSortClick?: () => void;
  alternateContent?: React.ReactNode;
}

export function PostTable(props: Props) {
  const columns: Column<PostRow>[] = props.condensed
    ? [
        {
          header: "Post",
          accessor: "content",
          transformer: (data: PostRow) => {
            return (
              <PostPreview
                title={data.contents.title}
                link={data.contents.link}
                excerpt={data.contents.content}
                showPreview={props.showPreview}
                subreddit={data.contents.subreddit}
                accountName={data.account}
                nsfw={data.contents.nsfw}
              />
            );
          },
        },
      ]
    : [
        {
          header: "Content",
          accessor: "content",
          transformer: (data: PostRow) => {
            return (
              <PostPreview
                title={data.contents.title}
                link={data.contents.link}
                excerpt={data.contents.content}
                showPreview={props.showPreview}
                nsfw={data.contents.nsfw}
              />
            );
          },
        },
        {
          header: "Posting Context",
          accessor: "account",
        },
      ];

  const userInfo = useUserInfo();

  const use12Hour =
    userInfo.state.userInfo.settings?.use_24_hour_time === false;
  const timeRow = makeTimeRow(
    props.dateMode,
    use12Hour,
    props.dateSortOrder,
    props.onDateSortClick
  );

  if (timeRow !== undefined) {
    columns.push(timeRow);
  }

  if (props.onDeleteClick || props.onEditClick) {
    const col: Column<PostRow> = {
      header: "",
      transformer: (postData) => {
        return generateEndButtons(
          props.onEditClick,
          props.onDeleteClick,
          postData
        );
      },
    };
    columns.push(col);
  }

  return (
    <RPTable
      rows={props.posts}
      columns={columns}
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
    ></RPTable>
  );
}

function makeTimeRow(
  dateMode: DateMode,
  hour12: boolean,
  order?: SortOrder,
  onDateSortClick?: () => void
): Column<PostRow> | undefined {
  if (dateMode === "date") {
    return {
      header: (
        <HStack>
          <div>Scheduled Date</div>
          {order !== undefined && (
            <IconButton
              onClick={onDateSortClick}
              size={"xs"}
              aria-label="change date sort"
              icon={order === "descending" ? <FiArrowDown /> : <FiArrowUp />}
              variant={"ghost"}
            />
          )}
        </HStack>
      ),
      accessor: "scheduled_date",
      transformer: (row: PostRow) => {
        const date = row.scheduled_date;
        const userLang = navigator.language;
        return new Date(date).toLocaleDateString(userLang, {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "numeric",
          minute: "numeric",
          hour12,
        });
      },
    };
  } else if (dateMode === "time") {
    return {
      header: "Time",
      accessor: "scheduled_date",
      transformer: (row: PostRow) => {
        const date = row.scheduled_date;
        const userLang = navigator.language;
        return new Date(date).toLocaleTimeString(userLang, {
          hour: "numeric",
          minute: "numeric",
          hour12,
        });
      },
    };
  }
  return undefined;
}

function generateEndButtons(
  onEditClick: Props["onEditClick"],
  onDeleteClick: Props["onDeleteClick"],
  data: PostRow
) {
  return (
    <HStack spacing="1">
      {onEditClick && (
        <IconButton
          icon={<FiEdit fontSize="1.25rem" />}
          variant="ghost"
          aria-label="Edit post"
          onClick={() => {
            onEditClick(data);
          }}
        />
      )}
      {onDeleteClick && (
        <IconButton
          icon={<FiTrash2 fontSize="1.25rem" />}
          variant="ghost"
          aria-label="Delete post"
          onClick={() => {
            onDeleteClick(data);
          }}
        />
      )}
    </HStack>
  );
}
