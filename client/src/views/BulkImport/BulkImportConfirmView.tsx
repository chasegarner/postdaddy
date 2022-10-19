import {
  Box,
  Button,
  ButtonGroup,
  HStack,
  IconButton,
  Stack,
  Text,
  Tooltip,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { FaFileImport, FaTrashRestore, FaUndo } from "react-icons/fa";
import { FiEdit, FiTrash2 } from "react-icons/fi";
import { HelpCircle } from "../../components/HelpCircle";
import RPTable, { Column } from "../../components/RPTable";
import { useUserInfo } from "../../context/UserInfoContext";
import { PostStub } from "../../model/posts";

interface Props {
  postData: PostStub[] | undefined;
  onCancel: () => void;
}

export function BulkImportConfirmView(props: Props) {
  const userInfo = useUserInfo();
  const use12Hour =
    userInfo.state.userInfo.settings?.use_24_hour_time === false;
  const timezone = userInfo.state.userInfo.settings?.timezone ?? undefined;

  const columns: Column<PostStub>[] = [
    {
      header: "#",
      transformer: (row) => `${row.csv_index}`,
    },
    {
      header: "Title",
      isValid: (data) => data.errors?.title === undefined,
      transformer: (data) => {
        return <Text fontWeight={"medium"}>{data.contents.title}</Text>;
      },
      invalidTransformer: (data) => (
        <>
          <Text fontWeight={"semibold"} color={"red.500"}>
            {substituteEmptyStringIfNecessary(data.contents.title)}
          </Text>
          <HelpCircle helpContent={data.errors!.title!.join("; ")} />
        </>
      ),
    },
    {
      header: "Content",
      isValid: (data) =>
        data.errors?.link === undefined && data.errors?.content === undefined,
      transformer: (data) => {
        return data.contents.link || data.contents.content;
      },
      invalidTransformer: (data) => (
        <>
          <Text fontWeight={"semibold"} color={"red.500"}>
            {data.contents.link || data.contents.content}
          </Text>
          <HelpCircle
            helpContent={(data.errors!.link || data.errors!.content)!.join(
              "; "
            )}
          />
        </>
      ),
    },
    {
      header: "Subreddit",
      isValid: (data) => data.errors?.subreddit === undefined,
      transformer: (data) => {
        return `r/${data.contents.subreddit}`;
      },
      invalidTransformer: (data) => (
        <>
          <Text fontWeight={"semibold"} color={"red.500"}>
            r/{data.contents.subreddit}
          </Text>
          <HelpCircle helpContent={data.errors!.subreddit!.join("; ")} />
        </>
      ),
    },
    {
      header: "Account",
      isValid: (data) => data.errors?.account === undefined,
      transformer: (data) => {
        return data.account;
      },
      invalidTransformer: (data) => (
        <HStack>
          <Text fontWeight={"semibold"} color={"red.500"}>
            {substituteEmptyStringIfNecessary(data.account)}
          </Text>
          <HelpCircle helpContent={data.errors!.account!.join("; ")} />
        </HStack>
      ),
    },
    {
      header: "Scheduled Date",
      accessor: "scheduled_date",
      transformer: (data) => {
        const date = data.scheduled_date;
        const userLang = navigator.language;
        const display = DateTime.fromISO(date)
          .setLocale(userLang)
          .setZone(timezone)
          .toLocaleString({
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric",
            hour: "numeric",
            minute: "numeric",
            hour12: use12Hour,
          });
        return (
          <>
            {display}
            {data.errors?.post_at && data.errors.post_at}
          </>
        );
      },
    },
    {
      header: "",
      transformer: (data, index) => (
        <ButtonGroup>
          <IconButton aria-label={`Edit row ${index + 1}`} icon={<FiEdit />} />
          <IconButton
            aria-label={`Delete row ${index + 1}`}
            icon={<FiTrash2 />}
          />
          <IconButton
            aria-label={`Restore row ${index + 1}`}
            icon={<FaTrashRestore />}
          />
        </ButtonGroup>
      ),
    },
  ];

  return (
    <Stack>
      <Box overflowX="auto">
        <RPTable columns={columns} rows={props.postData}></RPTable>
      </Box>
      <HStack pt={4} justify={"space-between"}>
        <Stack>
          <Button leftIcon={<FaUndo />} onClick={() => props.onCancel()}>
            Save and Exit
          </Button>
        </Stack>
        <Stack direction={{ base: "column", md: "row-reverse" }}>
          <Button colorScheme={"blue"} leftIcon={<FaFileImport />}>
            Import Posts
          </Button>
          <Button colorScheme="red" leftIcon={<FiTrash2 />}>
            Cancel Import
          </Button>
        </Stack>
      </HStack>
    </Stack>
  );
}

function substituteEmptyStringIfNecessary(value: string) {
  if (value.trim() === "") {
    return <Text as="i">{"(empty)"}</Text>;
  }
  return value;
}
