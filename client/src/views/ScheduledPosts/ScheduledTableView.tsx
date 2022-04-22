import {
  Box,
  Button,
  Container,
  HStack,
  IconButton,
  Select,
  Stack,
  Text,
  useDisclosure,
} from "@chakra-ui/react";
import * as React from "react";
import RPTable, { Column } from "../../components/RPTable";
import { Loadable } from "../../loadable";
import { PostData, PostRow } from "../../model/posts";
import { User } from "./User";
import { FiEdit, FiRefreshCw, FiTrash2 } from "react-icons/fi";
import { Link } from "react-router-dom";
import { RiAddFill } from "react-icons/ri";
import { RedditAccountSelect } from "../../components/RedditSelect";
import { useNavigate } from "react-router-dom";
import { Paths } from "../../routes";
import { TableWrapper } from "./TableWrapper";

interface Props {
  rows?: PostRow[];
  setIsOpen: (open: boolean) => void;
  setQueuedForDeletion: (toDelete: string) => void;
  selectedAccount: string | undefined;
  updateSelectedAccount: (s: string | undefined) => void;
  updateContents: (contents: Loadable<PostData>) => void;
}

export const ScheduledTableView = (props: Props) => {
  const dayViewDisclosure = useDisclosure();

  const navigate = useNavigate();

  const generateButtons = generateEndButtons.bind(
    undefined,
    props.setIsOpen,
    props.setQueuedForDeletion,
    navigate
  );

  const col: Column<PostRow> = {
    header: "",
    transformer: (postData) => {
      return generateButtons(postData);
    },
  };

  const columnsWithButtons = columns.concat([col]);

  const alternateContent = (
    <Box as="section" py={{ base: "4", md: "8" }}>
      <Container maxW="3xl">
        <Box borderRadius="lg" p={{ base: "4", md: "6" }}>
          <Stack
            direction="column"
            spacing={{ base: "5", md: "6" }}
            justify="space-between"
          >
            <Stack spacing="1">
              <Text fontSize="xl" fontWeight="medium">
                No posts scheduled...
              </Text>
              <Text fontSize="sm" color="muted">
                For the current filters at least.
              </Text>
            </Stack>
            <Stack>
              <Button
                as={Link}
                to={Paths.CreatePost}
                colorScheme={"gray"}
                iconSpacing="1"
                size={"xs"}
                variant={"outline"}
                leftIcon={<RiAddFill fontSize="1.25em" />}
              >
                {"Add one here..."}
              </Button>
            </Stack>
          </Stack>
        </Box>
      </Container>
    </Box>
  );

  const availableSubreddits = Array.from(
    new Set(props.rows?.map((value) => value.contents.subreddit))
  ).sort();

  return (
    <>
      <HStack justifyContent={"space-between"} alignItems={"flex-end"}>
        <Stack width={"100%"}>
          <Text>Reddit Account</Text>
          <RedditAccountSelect
            onChangeCallback={(value) => {
              if (value) {
                props.updateSelectedAccount(value);
              } else {
                props.updateSelectedAccount(undefined);
              }
              props.updateContents({ loading: "uninitalized" });
            }}
            value={props.selectedAccount}
            showAddNewAccount={false}
            selectProps={{
              rounded: "base",
              size: "md",
              placeholder: "All accounts",
              backgroundColor: "bg-surface",
            }}
          />
        </Stack>
        <Stack width={"100%"}>
          <Text>Subreddit</Text>
          <Select
            rounded="base"
            size="md"
            placeholder="All subreddits"
            backgroundColor="bg-surface"
          >
            {availableSubreddits.map((subreddit) => (
              <option key={subreddit}>{`r/${subreddit}`}</option>
            ))}
          </Select>
        </Stack>
        <Stack width={"100%"}>
          <Text>Date Range</Text>
          <Select
            rounded="base"
            size="md"
            placeholder="All posts"
            backgroundColor="bg-surface"
          >
            <option>Today</option>
            <option>This Week</option>
            <option>This Month</option>
          </Select>
        </Stack>
        <HStack>
          <IconButton
            aria-label="Refresh"
            icon={<FiRefreshCw fontSize="1.25rem" />}
            onClick={() => dayViewDisclosure.onOpen()}
          ></IconButton>
        </HStack>
      </HStack>
      <TableWrapper>
        <RPTable
          rows={props.rows}
          columns={columnsWithButtons}
          loadingRowCount={7}
          noDataContent={alternateContent}
          // TODO: Breaks border radius
          // tableHeadProps={{
          //   bg: useColorModeValue("blue.50", "blue.800"),
          // }}
          tableColumnHeaderProps={{
            whiteSpace: "nowrap",
            scope: "col",
          }}
          tableProps={{
            mb: props.rows?.length == 0 ? 0 : 8,
            fontSize: "sm",
          }}
        ></RPTable>
      </TableWrapper>
    </>
  );
};

const columns: Column<PostRow>[] = [
  {
    header: "Content",
    accessor: "content",
    transformer: (data: PostRow) => {
      return (
        <User
          title={data.contents.title}
          link={data.contents.link}
          excerpt={data.contents.content}
        />
      );
    },
  },
  {
    header: "Posting Context",
    accessor: "account",
  },
  {
    header: "Scheduled Date",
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
      });
    },
  },
];

function generateEndButtons(
  openModal: (open: boolean) => void,
  setRef: (toDelete: string) => void,
  navigate: ReturnType<typeof useNavigate>,
  data: PostRow
) {
  return (
    <HStack spacing="1">
      <IconButton
        icon={<FiEdit fontSize="1.25rem" />}
        variant="ghost"
        aria-label="Edit post"
        onClick={() => {
          navigate(`/edit-post/${data["id"]}`, { replace: false });
        }}
      />
      <IconButton
        icon={<FiTrash2 fontSize="1.25rem" />}
        variant="ghost"
        aria-label="Delete post"
        onClick={() => {
          openModal(true);
          setRef(data.id);
        }}
      />
    </HStack>
  );
}

export default ScheduledTableView;
