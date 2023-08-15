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
import RpTable, { Column } from "../../components/BaseTable";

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

export function ScheduledContentTable() {
  const isMobile = useBreakpointValue(
    { base: true, md: false },
    { ssr: false },
  );
  return (
    <Box
      bg="bg-surface"
      borderRadius={useBreakpointValue(
        { base: "none", md: "lg" },
        { ssr: false },
      )}
      boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
    >
      <Skeleton isLoaded>
        <Stack spacing="5">
          <Box overflowX="auto">
            <RpTable
              columns={columns}
              keyGetter={(row) => row.id}
              loadingRowCount={3}
              rows={testRows}
            />
          </Box>
          <Box pb="5" px={{ base: "4", md: "6" }}>
            <HStack justify="space-between" spacing="3">
              <ButtonGroup
                justifyContent="space-between"
                spacing="3"
                variant="secondary"
                width={{ base: "full", md: "auto" }}
              >
                <Button
                  colorScheme="blue"
                  leftIcon={<BsPlusLg />}
                  size="sm"
                  variant="solid"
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
}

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
    transformer: (account) => account.date.toISO(),
  },
  {
    header: "Scheduled By",
    accessor: "scheduledBy",
  },
  {
    header: "",
    transformer: (account) => (
      <HStack spacing="1">
        <IconButton
          aria-label="Delete account"
          icon={<FiTrash2 fontSize="1.25rem" />}
          variant="ghost"
        />
      </HStack>
    ),
  },
];

export function CompletedContentTable() {
  const isMobile = useBreakpointValue(
    { base: true, md: false },
    { ssr: false },
  );
  return (
    <Box
      bg="bg-surface"
      borderRadius={useBreakpointValue(
        { base: "none", md: "lg" },
        { ssr: false },
      )}
      boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
    >
      <Skeleton isLoaded>
        <Stack spacing="5">
          <Box overflowX="auto">
            <RpTable
              columns={completedColumns}
              keyGetter={(row) => row.id}
              loadingRowCount={3}
              rows={completedTestRows}
            />
          </Box>
        </Stack>
      </Skeleton>
    </Box>
  );
}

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
    transformer: (account) => (
      <HStack spacing="1">
        <IconButton
          aria-label="Visit post"
          icon={<FiExternalLink fontSize="1.25rem" />}
          variant="ghost"
        />
      </HStack>
    ),
  },
];
