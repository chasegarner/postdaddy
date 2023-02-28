import { Code, Icon, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FaMinus } from "react-icons/fa";
import RPTable, { Column } from "../../components/RPTable";

interface InstructionRow {
  columnName: string;
  description: string | React.ReactElement;
  example: string;
  default?: string;
}

// TODO: Combine content and link fields since they're mutally exclusive anyway...

const requiredRows: InstructionRow[] = [
  {
    columnName: "title",
    description: "Title for the post.",
    example: "Look at this cute doggo!",
  },
  {
    columnName: "text",
    description: (
      <Stack spacing={4}>
        <Text>Text content for the post.</Text>
        <Text>
          If included, don't put content in the <Code>link</Code> field.
        </Text>
      </Stack>
    ),
    example: "This is my text...",
  },
  {
    columnName: "link",
    description: (
      <Stack spacing={4}>
        <Text>Link for the post.</Text>
        <Text>
          If included, don't put content in the <Code>content</Code> field.
        </Text>
      </Stack>
    ),
    example: "https://i.imgur.com/12345",
  },
  {
    columnName: "subreddit",
    description: "Name of the subreddit to submit the post to.",
    example: "funny or r/funny",
  },
  {
    columnName: "account",
    description: "Name of the linked Reddit account to post with.",
    example: "ExcellentBathTub or u/ExcellentBathTub",
  },
  {
    columnName: "post_at",
    description:
      "Time at which to submit the post, or a value for the magic scheduler.",
    example: "TBD",
  },
];

const optionalRows: InstructionRow[] = [
  {
    columnName: "flair",
    description: "Title of the flair to assign to the post.",
    example: "TBD",
  },
  {
    columnName: "send_replies",
    description: "Sends all post comments to the inbox.",
    default: "true",
    example: "TBD",
  },
  {
    columnName: "nsfw",
    description: "Marks a post as NSFW (Not Safe for Work).",
    default: "false",
    example: "TBD",
  },
  {
    columnName: "spoiler",
    description:
      "Marks a post as containing a spoiler. Not available on all subreddits.",
    default: "false",
    example: "TBD",
  },
  {
    columnName: "oc",
    description:
      "Marks a post as being original content. Not available on all subreddits.",
    default: "false",
    example: "TBD",
  },
  {
    columnName: "delete_after",
    description: (
      <Stack spacing={4}>
        <Text>Amount of time after which to delete a post.</Text>
        <Text>
          If <Code>delete_if_below</Code> is specified, it will delete only if
          the score is less than the amount specified in the field.
        </Text>
      </Stack>
    ),
    example: "TBD",
  },
  {
    columnName: "delete_if_below",
    description: (
      <Stack spacing={4}>
        <Text>
          Minimum score required to not delete the post in the duration
          specified by <Code>delete_after</Code>.
        </Text>
        <Text>
          <Code>delete_after</Code> must be specified to use this field.
        </Text>
      </Stack>
    ),
    example: "TBD",
  },
  {
    columnName: "comment",
    description:
      "Comment added to the post immediately after the post is published. Made by the same user making the post. Leave empty for no comment.",
    example: "TBD",
  },
  // {
  //   columnName: "comment_user",
  //   description: (
  //     <Stack spacing={4}>
  //       <Text>Name of the account with which to post the comment.</Text>
  //       <Text>
  //         If not specified, defaults to the user selected in the{" "}
  //         <Code>account</Code> field.
  //       </Text>
  //     </Stack>
  //   ),
  //   example: "TBD",
  // },
];

const requiredFieldColumns: Column<InstructionRow>[] = [
  {
    header: "Column Name",
    transformer: (row) => <Code>{row.columnName}</Code>,
  },
  {
    header: "Description",
    transformer: (row) =>
      typeof row.description === "string" ? (
        <Text>{row.description}</Text>
      ) : (
        row.description
      ),
    whiteSpace: "normal",
    minWidth: "250px",
  },
  {
    header: "Example",
    transformer: (row) => <Text>{row.example}</Text>,
    whiteSpace: "normal",
  },
];

const optionalFieldColumns: Column<InstructionRow>[] = [
  {
    header: "Column Name",
    transformer: (row) => <Code>{row.columnName}</Code>,
  },
  {
    header: "Default Value (if empty)",
    transformer: (row) =>
      row.default ? <Code>{row.default}</Code> : <Icon as={FaMinus} />,
  },
  {
    header: "Description",
    transformer: (row) =>
      typeof row.description === "string" ? (
        <Text>{row.description}</Text>
      ) : (
        row.description
      ),
    whiteSpace: "normal",
    minWidth: "250px",
  },
];

export function RequiredFieldsTable() {
  return (
    <RPTable
      columns={requiredFieldColumns}
      rows={requiredRows}
      keyGetter={(row) => row.columnName}
    />
  );
}

export function OptionalFieldsTable() {
  return (
    <RPTable
      columns={optionalFieldColumns}
      rows={optionalRows}
      keyGetter={(row) => row.columnName}
    />
  );
}
