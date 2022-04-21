import {
  Box,
  Button,
  Container,
  HStack,
  IconButton,
  Select,
  Stack,
  Text,
  useColorModeValue,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import * as React from "react";
import ConfirmDialog from "../../components/ConfirmDialog";
import RPTable, { Column } from "../../components/RPTable";
import { Loadable, stateSpecificGet } from "../../loadable";
import { PostData, PostRow } from "../../model/posts";
import { User } from "./User";
import { runDeleteRequest } from "../../utils";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import {
  FiCalendar,
  FiEdit,
  FiList,
  FiRefreshCw,
  FiTrash2,
} from "react-icons/fi";
import { Link } from "react-router-dom";
import { RiAddFill } from "react-icons/ri";
import { RedditAccountSelect } from "../../components/RedditSelect";
import { useNavigate } from "react-router-dom";
import { Paths } from "../../routes";
import { TableWrapper } from "./TableWrapper";
import {
  RadioButton,
  RadioButtonGroup,
} from "../../components/RadioButtonGroup";
import { CalendarView } from "./CalendarView";
import { DayView } from "./DayView";
import { useUserInfo } from "../../context/UserInfoContext";

type ViewMode = "list" | "calendar";

export const ScheduledTableView = () => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [queuedForDeletion, setQueuedForDeletion] = React.useState("");
  const [awaitingDeletion, setAwaitingDeletion] = React.useState(false);
  const [viewMode, setViewMode] = React.useState<ViewMode>("list");
  const toast = useToast();
  const dayViewDisclosure = useDisclosure();
  const userInfo = useUserInfo();

  const navigate = useNavigate();

  const generateButtons = generateEndButtons.bind(
    undefined,
    setIsOpen,
    setQueuedForDeletion,
    navigate
  );

  const col: Column<PostRow> = {
    header: "",
    transformer: (postData) => {
      return generateButtons(postData);
    },
  };

  const columnsWithButtons = columns.concat([col]);

  const [contents, updateContents] = React.useState<Loadable<PostData>>({
    loading: "uninitalized",
  });
  const [selectedAccount, updateSelectedAccount] = React.useState<
    string | undefined
  >(undefined);

  // const alternateContent = (
  //   <>
  //   <Heading mb={"3"} size={"md"} color="gray.400">{"No posts scheduled."}</Heading>
  //   <Text>Add one here.</Text>
  //   </>
  // );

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

  React.useEffect(() => {
    if (contents.loading === "uninitalized") {
      const qArgs = selectedAccount ? { accounts: selectedAccount } : {};
      stateSpecificGet(
        "/posts",
        qArgs as Record<string, string>,
        updateContents
      );
    }
  }, [contents.loading]);
  const rows =
    contents.loading === "complete" && contents.result === "success"
      ? contents.data.posts
      : undefined;

  const availableSubreddits = Array.from(
    new Set(rows?.map((value) => value.contents.subreddit))
  ).sort();

  return (
    <>
      <Box as="section" py="4">
        <Box maxW={{ base: "xl", md: "7xl" }} mx="auto">
          <Box overflowX="auto">
            <HStack justifyContent={"space-between"} alignItems={"flex-end"}>
              <Stack width={"100%"}>
                <Text>Reddit Account</Text>
                <RedditAccountSelect
                  onChangeCallback={(value) => {
                    if (value) {
                      updateSelectedAccount(value);
                    } else {
                      updateSelectedAccount(undefined);
                    }
                    updateContents({ loading: "uninitalized" });
                  }}
                  value={selectedAccount}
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
              {viewMode === "list" && (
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
              )}
              <HStack>
                <RadioButtonGroup
                  defaultValue={
                    userInfo.state.userInfo.settings?.default_view ?? "list"
                  }
                  onChange={(value: ViewMode) => setViewMode(value)}
                >
                  <RadioButton leftIcon={<FiList />} value={"list"}>
                    List
                  </RadioButton>
                  <RadioButton leftIcon={<FiCalendar />} value={"calendar"}>
                    Calendar
                  </RadioButton>
                </RadioButtonGroup>
                <IconButton
                  aria-label="Refresh"
                  icon={<FiRefreshCw fontSize="1.25rem" />}
                  onClick={() => dayViewDisclosure.onOpen()}
                ></IconButton>
              </HStack>
            </HStack>
            {viewMode === "calendar" && (
              <>
                <CalendarView posts={rows} />
                <DayView
                  isOpen={dayViewDisclosure.isOpen}
                  onClose={dayViewDisclosure.onClose}
                  post={rows ? rows[0] : undefined}
                />
              </>
            )}
            {viewMode === "list" && (
              <TableWrapper>
                <RPTable
                  rows={rows}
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
                    mb: rows?.length == 0 ? 0 : 8,
                    fontSize: "sm",
                  }}
                ></RPTable>
              </TableWrapper>
            )}
            <ConfirmDialog
              title="Delete this post?"
              description="This action cannot be undone."
              isOpen={isOpen}
              okAction={() => {
                setAwaitingDeletion(true);
                callDelete(
                  "/posts",
                  { id: queuedForDeletion },
                  () => {
                    setIsOpen(false);
                    setAwaitingDeletion(false);
                    updateContents({ loading: "uninitalized" });
                    generateNotification(
                      {
                        title: "Post Deleted",
                        description: "Post deleted successfully.",
                        type: NotificationType.Informational,
                        hasClose: true,
                      },
                      toast
                    );
                  },
                  (error) => {
                    setIsOpen(false);
                    setAwaitingDeletion(false);
                    alert(error);
                  }
                );
                setQueuedForDeletion("");
              }}
              cancelAction={() => {
                setIsOpen(false);
                setQueuedForDeletion("");
              }}
              awaiting={awaitingDeletion}
            ></ConfirmDialog>
          </Box>
        </Box>
      </Box>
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

async function callDelete(
  path: string,
  body: object,
  success: () => void,
  failure: (error: Error | string) => void
) {
  try {
    await runDeleteRequest(`https://api.${SERVICE_URL}/v1/reddit${path}`, body);
    success();
  } catch (error) {
    let narrowedError: string | Error;
    if (error instanceof Error) {
      narrowedError = error;
    } else if (typeof error === "string") {
      narrowedError = error;
    } else {
      narrowedError = "An error occurred";
    }
    failure(narrowedError);
  }
}

export default ScheduledTableView;
