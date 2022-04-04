import {
  Box,
  Button,
  Heading,
  HStack,
  IconButton,
  useColorModeValue,
} from "@chakra-ui/react";
import * as React from "react";
import ConfirmDialog from "../../components/ConfirmDialog";
import LoadableSelect from "../../components/LoadableSelect";
import RPTable, { Column } from "../../components/RPTable";
import { Loadable, stateSpecificGet } from "../../loadable";
import { PostData, PostRow } from "../../model/posts";
import { User } from "./User";
import { runDeleteRequest } from "../../utils";
import {
  NotificationType,
  useNotificationInfo,
} from "../../context/NotificationContext";
import { FiEdit, FiTrash2 } from "react-icons/fi";

export const ScheduledTableView = () => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [queuedForDeletion, setQueuedForDeletion] = React.useState("");
  const [awaitingDeletion, setAwaitingDeletion] = React.useState(false);
  const generateButtons = generateEndButtons.bind(
    undefined,
    setIsOpen,
    setQueuedForDeletion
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

  const alternateContent = (
    <Heading color="gray.200">{"There's nothing here."}</Heading>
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

  const notificationInfo = useNotificationInfo();
  return (
    <>
      <Box as="section" py="4">
        <Box maxW={{ base: "xl", md: "7xl" }} mx="auto">
          <Box overflowX="auto">
            <HStack>
              <LoadableSelect
                onChangeCallback={(value) => {
                  if (value) {
                    updateSelectedAccount(value);
                  } else {
                    updateSelectedAccount(undefined);
                  }
                  updateContents({ loading: "uninitalized" });
                }}
                path="/context/accounts"
                rounded="base"
                size="sm"
                minW={"sm"}
                placeholder="All accounts"
              />
            </HStack>
            <RPTable
              rows={rows}
              columns={columnsWithButtons}
              loadingRowCount={7}
              noDataContent={alternateContent}
              tableHeadProps={{ bg: useColorModeValue("gray.50", "gray.800") }}
              tableColumnHeaderProps={{ whiteSpace: "nowrap", scope: "col" }}
              mt={8}
              mb={rows?.length == 0 ? 0 : 8}
              borderWidth="1px"
              fontSize="sm"
            ></RPTable>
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
                    notificationInfo.dispatch({
                      type: "push",
                      notification: {
                        title: "Post Deleted",
                        description: "Post deleted successfully.",
                        type: NotificationType.Informational,
                        hasClose: true,
                      },
                    });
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
  data: PostRow
) {
  return (
    <HStack spacing="1">
      <IconButton
        icon={<FiEdit fontSize="1.25rem" />}
        variant="ghost"
        aria-label="Edit post"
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
    await runDeleteRequest(
      `https://api.of-tools-beta.xyz/v1/reddit${path}`,
      body
    );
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
