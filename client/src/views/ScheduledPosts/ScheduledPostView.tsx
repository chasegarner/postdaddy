import React from "react";
import {
  Box,
  Divider,
  Flex,
  Stack,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import ScheduledTableView from "./ScheduledTableView";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import {
  RadioButton,
  RadioButtonGroup,
} from "../../components/RadioButtonGroup";
import { FiCalendar, FiList } from "react-icons/fi";
import { useUserInfo } from "../../context/UserInfoContext";
import { CalendarView } from "./CalendarView";
import { DayView } from "./DayView";
import ConfirmDialog from "../../components/ConfirmDialog";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import { runDeleteRequest } from "../../utils";
import { PostData } from "../../model/posts";
import { Loadable, stateSpecificGet } from "../../loadable";

type ViewMode = "list" | "calendar";

function ScheduledPostView() {
  const userInfo = useUserInfo();

  const defaultView = userInfo.state.userInfo.settings?.default_view ?? "list";

  const dayViewDisclosure = useDisclosure();
  const [isOpen, setIsOpen] = React.useState(false);
  const [queuedForDeletion, setQueuedForDeletion] = React.useState("");
  const [awaitingDeletion, setAwaitingDeletion] = React.useState(false);
  const [viewMode, setViewMode] = React.useState<ViewMode>(defaultView);
  const toast = useToast();

  const [contents, updateContents] = React.useState<Loadable<PostData>>({
    loading: "uninitalized",
  });
  const [selectedAccount, updateSelectedAccount] = React.useState<
    string | undefined
  >(undefined);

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

  return (
    <Flex direction="column" align="stretch" px={10} py={2}>
      <Stack
        direction={{ base: "column", md: "row" }}
        alignItems={{ base: "flex-start", md: "flex-end" }}
        justify={"space-between"}
        mb={4}
      >
        <HeadingGroup
          title="Scheduled Posts"
          description="See your scheduled posts."
        />
        {/* <ButtonGroup size="sm">
          <Button
            variant="outline"
            iconSpacing="1"
            leftIcon={<RiArrowRightDownLine fontSize="1.25em" />}
          >
            Import from CSV
          </Button>
          <Button
            as={Link}
            to={Paths.CreatePost}
            colorScheme={"blue"}
            iconSpacing="1"
            leftIcon={<RiAddFill fontSize="1.25em" />}
          >
            {"New Post"}
          </Button>
        </ButtonGroup> */}
        <RadioButtonGroup
          defaultValue={defaultView}
          onChange={(value: ViewMode) => setViewMode(value)}
        >
          <RadioButton leftIcon={<FiList />} value={"list"}>
            List
          </RadioButton>
          <RadioButton leftIcon={<FiCalendar />} value={"calendar"}>
            Calendar
          </RadioButton>
        </RadioButtonGroup>
      </Stack>
      <Divider mb={6} />
      <Box as="section" py="4">
        <Box maxW={{ base: "xl", md: "7xl" }} mx="auto">
          <Box overflowX="auto">
            {viewMode === "list" && (
              <ScheduledTableView
                setIsOpen={setIsOpen}
                setQueuedForDeletion={setQueuedForDeletion}
                selectedAccount={selectedAccount}
                updateSelectedAccount={updateSelectedAccount}
                updateContents={updateContents}
                rows={rows}
              ></ScheduledTableView>
            )}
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
    </Flex>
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

export default ScheduledPostView;
