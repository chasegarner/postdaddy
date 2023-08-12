import {
  Box,
  Button,
  ButtonGroup,
  HStack,
  IconButton,
  Skeleton,
  Stack,
  useBreakpointValue,
  useColorModeValue,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { BsPlusLg } from "react-icons/bs";
import { FiExternalLink, FiTrash2 } from "react-icons/fi";
import RPTable, { Column } from "../../components/RPTable";

interface ScheduleInfo {
  title: string;
  subreddit: string;
  account: string;
  date: DateTime;
  scheduledBy: string;
  id: string;
}

interface CompletedInfo {
  title: string;
  subreddit: string;
  account: string;
  scheduledBy: string;
  postedContext: any;
  id: string;
}

const testRows: ScheduleInfo[] = [
  {
    id: "1",
    title: "Boobies 4 U",
    subreddit: "r/smalltitties",
    account: "u/liltitgirl",
    date: DateTime.utc(),
    scheduledBy: "Chase",
  },
];

const completedTestRows: CompletedInfo[] = [
  {
    id: "2",
    title: "Boobies 4 U",
    subreddit: "r/smalltitties",
    account: "u/liltitgirl",
    postedContext: DateTime.utc(),
    scheduledBy: "Chase",
  },
];

export const ScheduledContentTable = () => {
  const isMobile = useBreakpointValue(
    { base: true, md: false },
    { ssr: false },
  );
  return (
    <Box
      bg="bg-surface"
      boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
      borderRadius={useBreakpointValue(
        { base: "none", md: "lg" },
        { ssr: false },
      )}
    >
      <Skeleton isLoaded={true}>
        <Stack spacing="5">
          <Box overflowX="auto">
            <RPTable
              rows={testRows}
              columns={columns}
              keyGetter={(row) => row.id}
              loadingRowCount={3}
            ></RPTable>
          </Box>
          <Box px={{ base: "4", md: "6" }} pb="5">
            <HStack spacing="3" justify="space-between">
              <ButtonGroup
                spacing="3"
                justifyContent="space-between"
                width={{ base: "full", md: "auto" }}
                variant="secondary"
              >
                <Button
                  leftIcon={<BsPlusLg />}
                  variant={"solid"}
                  colorScheme={"blue"}
                  size={"sm"}
                >
                  Schedule a Post
                </Button>
              </ButtonGroup>
            </HStack>
          </Box>
        </Stack>
      </Skeleton>
    </Box>
  );
};

const columns: Column<ScheduleInfo>[] = [
  {
    header: "Title",
    accessor: "title",
  },
  {
    header: "Subreddit",
    accessor: "subreddit",
  },
  {
    header: "Account",
    accessor: "account",
  },
  {
    header: "Date",
    transformer: (account) => {
      return account.date.toISO();
    },
  },
  {
    header: "Scheduled By",
    accessor: "scheduledBy",
  },
  {
    header: "",
    transformer: (account) => {
      return (
        <HStack spacing="1">
          <IconButton
            icon={<FiTrash2 fontSize="1.25rem" />}
            variant="ghost"
            aria-label="Delete account"
          />
        </HStack>
      );
    },
  },
];

export const CompletedContentTable = () => {
  const isMobile = useBreakpointValue(
    { base: true, md: false },
    { ssr: false },
  );
  return (
    <Box
      bg="bg-surface"
      boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
      borderRadius={useBreakpointValue(
        { base: "none", md: "lg" },
        { ssr: false },
      )}
    >
      <Skeleton isLoaded={true}>
        <Stack spacing="5">
          <Box overflowX="auto">
            <RPTable
              rows={completedTestRows}
              columns={completedColumns}
              keyGetter={(row) => row.id}
              loadingRowCount={3}
            ></RPTable>
          </Box>
        </Stack>
      </Skeleton>
    </Box>
  );
};

const completedColumns: Column<CompletedInfo>[] = [
  {
    header: "Title",
    accessor: "title",
  },
  {
    header: "Subreddit",
    accessor: "subreddit",
  },
  {
    header: "Account",
    accessor: "account",
  },
  // {
  //   header: "Date",
  //   transformer: (account) => {
  //     return account.date.toISOString()
  //   }
  // },
  {
    header: "Scheduled By",
    accessor: "scheduledBy",
  },
  {
    header: "",
    transformer: (account) => {
      return (
        <HStack spacing="1">
          <IconButton
            icon={<FiExternalLink fontSize="1.25rem" />}
            variant="ghost"
            aria-label="Visit post"
          />
        </HStack>
      );
    },
  },
];
