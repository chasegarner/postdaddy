import {
  Avatar,
  Badge,
  Box,
  Button,
  ButtonGroup,
  HStack,
  IconButton,
  Skeleton,
  Stack,
  StackProps,
  Text,
  Tooltip,
  useBreakpointValue,
  useColorModeValue,
  useToast,
} from "@chakra-ui/react";
import * as React from "react";
import { BsPlusLg } from "react-icons/bs";
import { FiTrash2 } from "react-icons/fi";
import RPTable, { Column } from "../../components/RPTable";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import {
  hasPersonalSubscription,
  hasUserMaxxedRedditConnections,
  RedditAccount,
  reloadUserInfo,
  useUserInfo,
} from "../../context/UserInfoContext";
import { runDeleteRequest, runPostRequest } from "../../utils";
import { HeadingGroup } from "./HeadingGroup";
import { DateTime } from "luxon";
import ConfirmDialog from "../../components/ConfirmDialog";
import { isTeamSelected } from "../../team";

export const RedditAccountSettings = (props: StackProps) => {
  const userData = useUserInfo();
  const teamSelected = isTeamSelected();
  return (
    <Stack as="section" spacing="6" {...props}>
      <HeadingGroup
        title="Reddit Accounts"
        description={
          teamSelected
            ? undefined
            : "Connect accounts to schedule content. Go to Reddit.com and sign into the account that you want to link, then return to this page to link the account."
        }
        size={"xs"}
      />
      <AccountsTable
        accounts={userData.state.currentPlan.redditAccounts}
        readOnly={teamSelected}
      />
    </Stack>
  );
};

interface Props {
  accounts: RedditAccount[] | undefined;
  readOnly: boolean;
}

export const AccountsTable = (props: Props) => {
  const isMobile = useBreakpointValue({ base: true, md: false });
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false);
  const [selectedAccount, setSelectedAccount] = React.useState("");
  const [isDeleting, setIsDeleting] = React.useState(false);

  const userData = useUserInfo();
  const timezone = userData.state.userInfo.settings?.timezone ?? undefined;

  const {
    numberOfConnectedRedditAccounts,
    redditAccountConnectionLimit,
    accountsMaxed,
  } = hasUserMaxxedRedditConnections(userData.state);

  const toast = useToast();

  const limits =
    redditAccountConnectionLimit === null
      ? ""
      : ` (${numberOfConnectedRedditAccounts}/${redditAccountConnectionLimit})`;

  function buildColumns(): Column<RedditAccount>[] {
    const columns: Column<RedditAccount>[] = [
      {
        header: "Name",
        transformer: (account) => {
          return (
            <HStack spacing="3">
              <Avatar
                src={account.avatar}
                name={account.username}
                boxSize="10"
              />
              <Box>
                <Text fontWeight="medium">{account.username}</Text>
                <Text color="muted">{"u/" + account.username}</Text>
              </Box>
            </HStack>
          );
        },
      },
      {
        header: "Creation date",
        transformer: (account) => {
          const date = DateTime.fromISO(account.date_created);
          const durationAgo = date.toRelativeCalendar();
          // TODO: Set zone
          return durationAgo !== null
            ? durationAgo
            : date
                .setLocale(navigator.language)
                .setZone(timezone)
                .toLocaleString(DateTime.DATE_FULL);
        },
      },
      {
        header: "Total Karma",
        transformer: (account) => {
          return `${account.comment_karma + account.link_karma}`;
        },
      },
      {
        header: "Rating",
        transformer: (account) => {
          return (
            <Badge size="sm" colorScheme={account.score}>
              {account.score}
            </Badge>
          );
        },
      },
    ];
    if (!props.readOnly) {
      columns.push({
        header: "",
        transformer: (account) => {
          return (
            <HStack spacing="1">
              <IconButton
                icon={<FiTrash2 fontSize="1.25rem" />}
                variant="ghost"
                aria-label="Delete account"
                onClick={() => {
                  setIsDeleteDialogOpen(true);
                  setSelectedAccount(account.username);
                }}
              />
            </HStack>
          );
        },
      });
    }
    return columns;
  }

  return (
    <>
      <Box
        bg="bg-surface"
        boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
        borderRadius={useBreakpointValue({ base: "none", md: "lg" })}
      >
        <Skeleton isLoaded={props.accounts !== undefined}>
          <Stack spacing="5">
            <Box overflowX="auto">
              <RPTable
                rows={props.accounts}
                columns={buildColumns()}
                loadingRowCount={3}
              ></RPTable>
            </Box>
            {!props.readOnly && (
              <Box px={{ base: "4", md: "6" }} pb="5">
                <HStack spacing="3" justify="space-between">
                  <ButtonGroup
                    spacing="3"
                    justifyContent="space-between"
                    width={{ base: "full", md: "auto" }}
                    variant="secondary"
                  >
                    <Tooltip
                      hasArrow={true}
                      label={
                        hasPersonalSubscription(userData.state)
                          ? "Upgrade to a business account to link more accounts."
                          : "Upgrade your plan to link more accounts."
                      }
                      fontSize="sm"
                      isDisabled={!accountsMaxed}
                      shouldWrapChildren
                      mt="1"
                    >
                      <Button
                        leftIcon={<BsPlusLg />}
                        variant={"solid"}
                        // colorScheme={accountsMaxed ? "gray" : "blue"}
                        isDisabled={accountsMaxed}
                        onClick={() => addRedditAccount(toast)}
                        size={"sm"}
                      >
                        Link a Reddit Account{limits}
                      </Button>
                    </Tooltip>
                  </ButtonGroup>
                </HStack>
              </Box>
            )}
          </Stack>
        </Skeleton>
      </Box>
      {/* TODO: On a connection deletion, the user can have 3 options. Leave all scheduled posts as is, reassign posts to a different account, or delete all associated with the account. */}
      <ConfirmDialog
        title="Delete Reddit account connection?"
        description={
          <>
            <Text
              mb={2}
            >{`The connection to Reddit account "${selectedAccount}" will be deleted. All content currently scheduled for this account will fail to post unless they are assigned a new account before the scheduled post date.`}</Text>
            <Text mb={2}>This account may be reconnected later.</Text>
          </>
        }
        actionName={`Delete "${selectedAccount}"`}
        isOpen={isDeleteDialogOpen}
        okAction={() => {
          setIsDeleting(true);
          callDelete(
            selectedAccount,
            () => {
              setIsDeleteDialogOpen(false);
              setIsDeleting(false);
              reloadUserInfo(userData.dispatch);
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
              setIsDeleteDialogOpen(false);
              setIsDeleting(false);
              alert(error);
            }
          );
          setSelectedAccount("");
        }}
        cancelAction={() => {
          setIsDeleteDialogOpen(false);
          setSelectedAccount("");
        }}
        awaiting={isDeleting}
      ></ConfirmDialog>
    </>
  );
};

async function addRedditAccount(toast: ReturnType<typeof useToast>) {
  const response = await runPostRequest(
    `https://api.${SERVICE_URL}/v1/reddit/connect-account`
  );
  if (response.status === 202) {
    window.location = response.body["redirect_uri"];
  } else {
    generateNotification(
      {
        title: "Could not connect Reddit account.",
        description: response.body["error"],
        type: NotificationType.Error,
        hasClose: true,
      },
      toast
    );
  }
}

async function callDelete(
  account: string,
  success: () => void,
  failure: (error: Error | string) => void
) {
  try {
    await runDeleteRequest(`https://api.${SERVICE_URL}/v1/reddit/account`, {
      account: account,
    });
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
