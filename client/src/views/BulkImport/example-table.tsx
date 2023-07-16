import {
  Code,
  HStack,
  Icon,
  IconButton,
  LinkBox,
  LinkOverlay,
  Stack,
  Text,
  TextProps,
  useColorModeValue,
} from "@chakra-ui/react";
import React from "react";
import { FaMinus, FaQuestionCircle, FaRegQuestionCircle } from "react-icons/fa";
import RPTable, { Column } from "../../components/RPTable";
import { useManagedDrawer } from "../../components/ManagedDrawer";

interface InstructionRow {
  columnName: string;
  description: string | React.ReactElement;
  default?: string;
}

interface DocTextProps extends Omit<TextProps, "lineHeight"> {}

function DocText(props: DocTextProps) {
  return (
    <Text lineHeight={"1.7"} {...props}>
      {props.children}
    </Text>
  );
}

const requiredRows: InstructionRow[] = [
  {
    columnName: "title",
    description: (
      <DocText>
        Title for the post. Must be between 1 and 300 characters, although many
        subreddits have different title length requirements.
      </DocText>
    ),
  },
  {
    columnName: "text",
    description: (
      <>
        <DocText>
          Text content for the post. Can be up to 40,000 characters, although
          many subreddits have different rules for text content length.
        </DocText>
        <DocText>
          If included, don't include content in the <Code>link</Code> or{" "}
          <Code>file</Code> fields.
        </DocText>
      </>
    ),
  },
  {
    columnName: "link",
    description: (
      <>
        <DocText>
          Link for the post. Must be a valid URL. Links without a{" "}
          <Code>http://</Code> or <Code>https://</Code> prefix will have{" "}
          <Code>https://</Code> added to them by default.
        </DocText>
        <DocText>
          If included, don't include content in the <Code>text</Code> or{" "}
          <Code>file</Code> fields.
        </DocText>
      </>
    ),
  },
  {
    columnName: "file",
    description: (
      <>
        <DocText>Name of a file in "My Content".</DocText>
        <DocText>
          If included, don't include content in the <Code>text</Code> or{" "}
          <Code>link</Code> fields.
        </DocText>
      </>
    ),
  },
  {
    columnName: "subreddit",
    description: (
      <DocText>
        Name of the subreddit to submit the post to. Can be formatted as{" "}
        <Code>SubredditName</Code> or <Code>/r/SubredditName</Code>.
      </DocText>
    ),
  },
  {
    columnName: "account",
    description: (
      <DocText>
        Name of the linked Reddit account to post with. Can be formatted as{" "}
        <Code>SampleAccount</Code> or <Code>/u/SampleAccount</Code>.
      </DocText>
    ),
  },
  {
    columnName: "post_at",
    description: (
      <>
        <DocText>Date and time at which to schedule the post.</DocText>
        <DocText>
          <Code>YYYY-MM-DD HH:MM</Code> is the recommended format, but many
          common date and time formats are recognized.
        </DocText>
        <DocText>
          To use the best time feature, specify an absolute or relative date
          prefixed with <Code>best_</Code>. For example, to use the best time
          for tomorrow, use <Code>best_tomorrow</Code>. To use the best time on
          a specific date, use <Code>best_2024-03-01</Code>.
        </DocText>
        <DocText>
          You can also use statements like <Code>best_next_wednesday</Code>,{" "}
          <Code>best_in_3_saturdays</Code>, and <Code>best_in_90_days</Code>.
        </DocText>
        <DocText>
          The timezone for all uploaded posts is determined by your current
          timezone setting.
        </DocText>
      </>
    ),
  },
];

const optionalRows: InstructionRow[] = [
  {
    columnName: "flair",
    description: (
      <DocText>
        Title of the flair to assign to the post. If the flair contains an
        emoji, will attempt to match the text best as possible.
      </DocText>
    ),
  },
  {
    columnName: "send_replies",
    description: (
      <DocText>Sends all comments on the post to direct message inbox.</DocText>
    ),
    default: "yes",
  },
  {
    columnName: "nsfw",
    description: <DocText>Marks a post as NSFW (Not Safe for Work).</DocText>,
    default: "no",
  },
  {
    columnName: "spoiler",
    description: (
      <DocText>
        Marks a post as containing a spoiler. Not available on all subreddits.
      </DocText>
    ),
    default: "no",
  },
  {
    columnName: "oc",
    description: (
      <DocText>
        Marks a post as original content. Not available on all subreddits.
      </DocText>
    ),
    default: "no",
  },
  {
    columnName: "delete_after",
    description: (
      <>
        <DocText>
          Amount of time after which to delete a post. Accepts a number suffixed
          with <Code>d</Code> (for days) or <Code>h</Code> (for hours). For
          example, <Code>12h</Code> or <Code>3d</Code>. Cannot exceed 96 hours
          (4 days).
        </DocText>
        <DocText>
          If <Code>delete_if_below</Code> is specified, it will delete only if
          the score is less than the amount specified in the field.
        </DocText>
      </>
    ),
  },
  {
    columnName: "delete_if_below",
    description: (
      <>
        <DocText>
          Minimum score required to not delete the post in the duration
          specified by <Code>delete_after</Code>. Must be a number.
        </DocText>
        <DocText>
          <Code>delete_after</Code> must be provided to use this field.
        </DocText>
      </>
    ),
  },
  {
    columnName: "comment",
    description: (
      <DocText>
        Comment added to the post immediately after the post is published. Leave
        empty for no comment. Comments can be up to 10,000 characters long.
      </DocText>
    ),
  },
];

const requiredFieldColumns: Column<InstructionRow>[] = [
  {
    header: "Column Name",
    transformer: (row) => <Code>{row.columnName}</Code>,
  },
  {
    header: "Description",
    transformer: (row) => (
      <Stack spacing={4}>
        {typeof row.description === "string" ? (
          <DocText>{row.description}</DocText>
        ) : (
          row.description
        )}
      </Stack>
    ),
    whiteSpace: "normal",
    minWidth: "250px",
  },
];

const optionalFieldColumns: Column<InstructionRow>[] = [
  {
    header: "Column Name",
    transformer: (row) => <Code>{row.columnName}</Code>,
  },
  {
    header: "Value If Empty",
    transformer: (row) =>
      row.default ? <Code>{row.default}</Code> : <Icon as={FaMinus} />,
  },
  {
    header: "Description",
    transformer: (row) => (
      <Stack spacing={4}>
        {typeof row.description === "string" ? (
          <DocText>{row.description}</DocText>
        ) : (
          row.description
        )}
      </Stack>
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

export function RequiredFieldsList() {
  const { showDrawer } = useManagedDrawer();
  const dividerColor = useColorModeValue("gray.200", "gray.700");
  return (
    <Stack spacing={0}>
      {requiredRows.map((row) => (
        <HStack
          borderBottom={"1px"}
          borderColor={dividerColor}
          pt="3"
          pb="11px"
          key={row.columnName}
          align={"center"}
          justify={"space-between"}
        >
          <Text fontWeight={"medium"}>{row.columnName}</Text>
          <IconButton
            aria-label={`Instructions for required column ${row.columnName}`}
            icon={<FaRegQuestionCircle />}
            onClick={() =>
              showDrawer({
                title: (
                  <Stack spacing={"1"}>
                    <Text>{row.columnName}</Text>
                    <Text
                      color="gray.500"
                      fontWeight={"normal"}
                      fontSize={"sm"}
                    >
                      Required Column
                    </Text>
                  </Stack>
                ),
                children: <Stack spacing={3}>{row.description}</Stack>,
                action: (close) => close(),
              })
            }
          />
        </HStack>
      ))}
    </Stack>
  );
}

export function OptionalFieldsList() {
  const { showDrawer } = useManagedDrawer();
  const dividerColor = useColorModeValue("gray.200", "gray.700");
  return (
    <Stack spacing={0}>
      {optionalRows.map((row) => (
        <HStack
          borderBottom={"1px"}
          borderColor={dividerColor}
          pt="3"
          pb="11px"
          key={row.columnName}
          align={"center"}
          justify={"space-between"}
        >
          <Stack spacing={0}>
            <Text fontWeight={"medium"}>{row.columnName}</Text>
            <Text color="gray.500" fontSize={"xs"}>
              Default: {row.default ? row.default : "(empty)"}
            </Text>
          </Stack>
          <IconButton
            onClick={() =>
              showDrawer({
                title: (
                  <Stack spacing={"1"}>
                    <Text>{row.columnName}</Text>
                    <Text
                      color="gray.500"
                      fontWeight={"normal"}
                      fontSize={"sm"}
                    >
                      Optional Column
                    </Text>
                  </Stack>
                ),
                children: <Stack spacing={3}>{row.description}</Stack>,
                action: (close) => close(),
              })
            }
            aria-label={`Instructions for optional column ${row.columnName}`}
            icon={<FaRegQuestionCircle />}
          />
        </HStack>
      ))}
    </Stack>
  );
}
