import React from "react";
import {
  ButtonGroup,
  HStack,
  Icon,
  IconButton,
  Spinner,
  Stack,
  Text,
  Tooltip,
} from "@chakra-ui/react";
import { FaCheck, FaMinus, FaTrashRestore } from "react-icons/fa";
import { Column, FloatingColumn } from "@/components/BaseTable";
import { ValidatedPostStub } from "@/model/posts";
import { buildFlair } from "@/views/CreateView/components/FlairSelect";
import { PostPreview } from "@/views/ScheduledPosts/PostPreview";
import { BooleanDisplay } from "./components/BooleanDisplay";
import { InvalidFieldDisplay } from "./components/InvalidFieldDisplay";
import { TimeInvervalDisplay } from "./components/TimeIntervalDisplay";
import { buildContentField } from "./schema";
import { DateTime } from "luxon";
import { FiEdit, FiTrash2 } from "react-icons/fi";

interface ShowTypes {
  spoilers?: boolean;
  flair?: boolean;
  deletion?: boolean;
  comments?: boolean;
}

export function buildImportTableColumns(
  use24HourTime: boolean,
  show: ShowTypes,
) {
  const columns: Column<ValidatedPostStub, string[]>[] = [
    {
      header: "Content",
      errors: (stub) =>
        stub.data.errors?.title ||
        stub.data.errors?.text ||
        stub.data.errors?.link ||
        stub.data.errors?.file_id,
      transformer: (stub) => {
        const title =
          stub.data.content.title.trim() === ""
            ? "(empty)"
            : stub.data.content.title;
        const contents = buildContentField(stub);
        return (
          <PostPreview
            contentError={
              stub.data.errors?.text?.join("; ") ||
              stub.data.errors?.link?.join("; ") ||
              stub.data.errors?.file_id?.join("; ")
            }
            contents={contents}
            nsfw={
              stub.data.content.nsfw ||
              (contents.type === "media" &&
                contents.info?.classification !== "sfw")
            }
            showPreview
            title={title}
            titleError={stub.data.errors?.title?.join("; ")}
            maxWidth="xs"
          />
        );
      },
    },
    {
      header: "Subreddit",
      errors: (stub) => stub.data.errors?.subreddit,
      transformer: (stub) =>
        makeSubredditDisplayName(stub.data.content.subreddit),
      errorTransformer: (stub, errors) => (
        <InvalidFieldDisplay
          content={makeSubredditDisplayName(stub.data.content.subreddit)}
          errors={errors}
        />
      ),
    },
    {
      header: "Account",
      errors: (stub) => stub.data.errors?.account,
      transformer: (stub) => stub.data.account,
      errorTransformer: (stub, errors) => (
        <InvalidFieldDisplay content={stub.data.account} errors={errors} />
      ),
    },
    {
      header: "Scheduled Date",
      accessor: "scheduled_date",
      transformer: (stub) => displayDateField(stub, use24HourTime),
      errors: (stub) => stub.data.errors?.scheduled_date,
      errorTransformer: (stub, errors) => (
        <InvalidFieldDisplay
          content={displayDateField(stub, use24HourTime)}
          errors={errors}
        />
      ),
    },
    {
      header: "Send Replies",
      errors: (stub) => stub.data.errors?.send_replies,
      transformer: (stub) => (
        <BooleanDisplay value={stub.data.content.send_replies_to_inbox} />
      ),
      errorTransformer: (stub, errors) => (
        <InvalidFieldDisplay
          content={`${stub.data.content.send_replies_to_inbox}`}
          errors={errors}
        />
      ),
      align: "center",
    },
    {
      header: "NSFW",
      errors: (stub) => stub.data.errors?.nsfw,
      transformer: (stub) => <BooleanDisplay value={stub.data.content.nsfw} />,
      errorTransformer: (stub, errors) => (
        <InvalidFieldDisplay
          content={`${stub.data.content.nsfw}`}
          errors={errors}
        />
      ),
      align: "center",
    },
  ];

  if (show.spoilers) {
    columns.push({
      header: "Spoilers",
      errors: (stub) => stub.data.errors?.spoiler,
      transformer: (stub) => (
        <BooleanDisplay value={stub.data.content.spoilers} />
      ),
      errorTransformer: (stub, errors) => (
        <InvalidFieldDisplay
          content={`${stub.data.content.spoilers}`}
          errors={errors}
        />
      ),
      align: "center",
    });
  }

  // if (show.oc) {
  columns.push({
    header: "OC",
    errors: (stub) => stub.data.errors?.oc,
    transformer: (stub) => (
      <BooleanDisplay value={stub.data.content.original_content} />
    ),
    errorTransformer: (stub, errors) => (
      <InvalidFieldDisplay
        content={`${stub.data.content.original_content}`}
        errors={errors}
      />
    ),
    align: "center",
  });
  // }

  if (show.flair) {
    columns.push({
      header: "Flair",
      errors: (stub) => stub.data.errors?.flair,
      transformer: (stub) =>
        (stub.display?.flair
          ? buildFlair(stub.display.flair)
          : stub.data.content.flair) ?? <Icon as={FaMinus} />,
      errorTransformer: (stub, errors) => (
        <InvalidFieldDisplay
          content={stub.data.content.flair}
          errors={errors}
        />
      ),
    });
  }

  if (show.comments) {
    columns.push({
      header: "Comment",
      errors: (stub) => stub.data.errors?.comment,
      transformer: (stub) =>
        (
          <Text
            minW="64"
            maxW="72"
            overflowX={"hidden"}
            textOverflow={"ellipsis"}
            whiteSpace={"break-spaces"}
            noOfLines={2}
          >
            {stub.data.content.comments?.[0]?.body}
          </Text>
        ) ?? <Icon as={FaMinus} />,
      errorTransformer: (stub, errors) => (
        <InvalidFieldDisplay
          content={stub.data.content.comments?.[0]?.body}
          errors={errors}
        />
      ),
    });
  }

  if (show.deletion) {
    columns.push(
      {
        header: "Delete After",
        errors: (stub) => stub.data.errors?.delete_after,
        transformer: (stub) => (
          <TimeInvervalDisplay
            hours={stub.data.deletion_options?.interval_in_hours}
          />
        ),
        errorTransformer: (stub, errors) => (
          <InvalidFieldDisplay
            content={`${stub.data.deletion_options!.interval_in_hours!}`}
            errors={errors}
          />
        ),
      },
      {
        header: "Delete If Less Than",
        errors: (stub) => stub.data.errors?.deletion_threshold,
        transformer: (stub) => {
          const threshold = stub.data.deletion_options?.karma_threshold;
          return typeof threshold === "number" ? (
            `${threshold} point${threshold === 1 ? "" : "s"}`
          ) : (
            <Icon as={FaMinus} />
          );
        },
        errorTransformer: (stub, errors) => (
          <InvalidFieldDisplay
            content={`${stub.data.deletion_options!.karma_threshold!}`}
            errors={errors}
          />
        ),
      },
    );
  }

  return columns;
}

function displayDateField(stub: ValidatedPostStub, use24HourTime: boolean) {
  if (stub.display?.loading_time === true) {
    return (
      <HStack>
        <Spinner size="sm" />
        <Text>Loading best time...</Text>
      </HStack>
    );
  }
  if (stub.data.scheduled_date === "") {
    return <Text as="i">(empty)</Text>;
  }
  return transformDate(stub, use24HourTime);
}

function transformDate(stub: ValidatedPostStub, use24HourTime: boolean) {
  const dateString = stub.data.scheduled_date;
  const userLang = navigator.language;
  const date = DateTime.fromISO(dateString);
  if (!date.isValid) {
    return dateString;
  }
  return date.setLocale(userLang).toLocaleString({
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    hour12: !use24HourTime,
    timeZone: "utc",
  });
}

export function buildImportTableFloatingLeftColumn() {
  const leftFloatingColumn: FloatingColumn<ValidatedPostStub> = {
    header: "#",
    builder: (row) => `${row.data.csv_index}`,
  };
  return leftFloatingColumn;
}

export function buildImportTableFloatingRightColumn(
  onEditClick: (stub: ValidatedPostStub) => void,
  onDeleteClick: (stub: ValidatedPostStub) => void,
) {
  const rightFloatingColumn: FloatingColumn<ValidatedPostStub> = {
    builder: (row) => (
      <ButtonGroup>
        {row.data.marked_as_scheduled && (
          <Stack align="center" justify="center" pl={8}>
            <Tooltip label="Previously imported.">
              <span>
                <Icon as={FaCheck} boxSize={5} color="green.500" flexGrow={1} />
              </span>
            </Tooltip>
          </Stack>
        )}
        {!row.data.marked_as_deleted && !row.data.marked_as_scheduled && (
          <>
            <Tooltip
              isDisabled={row.display?.loading_time !== true}
              label="Can't edit until best time is loaded."
            >
              <span>
                <IconButton
                  aria-label={`Edit row ${row.data.csv_index}`}
                  icon={<FiEdit />}
                  isDisabled={row.display?.loading_time === true}
                  onClick={() => onEditClick(row)}
                />
              </span>
            </Tooltip>
            <IconButton
              aria-label={`Delete row ${row.data.csv_index}`}
              icon={<FiTrash2 />}
              onClick={() => onDeleteClick(row)}
            />
          </>
        )}
        {row.data.marked_as_deleted && (
          <IconButton
            aria-label={`Restore row ${row.data.csv_index}`}
            icon={<FaTrashRestore />}
          />
        )}
      </ButtonGroup>
    ),
  };
  return rightFloatingColumn;
}

function makeSubredditDisplayName(subredditName: string) {
  if (subredditName.trim() === "") {
    return "";
  }
  if (subredditName.startsWith("u_")) {
    return `u/${subredditName.slice(2)}`;
  }
  return `r/${subredditName}`;
}
