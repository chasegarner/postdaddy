import {
  Avatar,
  Box,
  Button,
  ButtonGroup,
  HStack,
  Icon,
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
import { RPTable, Column } from "../../components/RPTable";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../context/NotificationContext";
import {
  useContextDispatch,
  hasPersonalSubscription,
  hasUserMaxxedRedditConnections,
  reloadUserInfo,
  useApplicationContext,
} from "../../context/UserInfoContext";
import { HeadingGroup } from "./HeadingGroup";
import { DateTime } from "luxon";
import { isTeamSelected } from "../../team";
import { connectRedditAccount, removeRedditAccount } from "../../api/reddit";
import { RedditAccount } from "../../model/app-context";
import { useActionModal } from "../../components/ActionDialog";
import { useSearchParams } from "react-router-dom";
import { FaExclamationTriangle, FaHammer, FaLink } from "react-icons/fa";

export const RedditAccountSettings = (props: StackProps) => {
  const appContext = useApplicationContext();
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
        accounts={appContext.context.reddit.accounts}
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
  const isMobile = useBreakpointValue(
    { base: true, md: false },
    { ssr: false }
  );

  const appContext = useApplicationContext();
  const contextDispatch = useContextDispatch();
  const timezone = appContext.user.settings.timezone ?? undefined;

  const { showModal } = useActionModal();

  const {
    numberOfConnectedRedditAccounts,
    redditAccountConnectionLimit,
    accountsMaxed,
  } = hasUserMaxxedRedditConnections(appContext);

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
                {account.linked === false && <AuthorizationError />}
              </Box>
            </HStack>
          );
        },
      },
      {
        header: "Account Created",
        transformer: (account) => {
          const date = DateTime.fromISO(account.date_created)
            .setZone(timezone)
            .setLocale(navigator.language);
          const durationAgo = date.toRelative();
          return durationAgo !== null
            ? durationAgo
            : date.toLocaleString(DateTime.DATE_FULL);
        },
      },
      {
        header: "Total Karma",
        transformer: (account) => {
          return `${(
            account.comment_karma + account.link_karma
          ).toLocaleString()}`;
        },
      },
      // {
      //   header: "Rating",
      //   transformer: (account) => {
      //     return (
      //       <Badge size="sm" colorScheme={account.score}>
      //         {account.score}
      //       </Badge>
      //     );
      //   },
      // },
    ];
    if (!props.readOnly) {
      columns.push({
        header: "",
        transformer: (account) => {
          return (
            <HStack spacing="1">
              {account.linked === false && (
                <IconButton
                  aria-label="Relink"
                  icon={<FaHammer />}
                  variant={"ghost"}
                  onClick={() => addRedditAccount(toast)}
                />
              )}
              <IconButton
                icon={<FiTrash2 fontSize="1.25rem" />}
                variant="ghost"
                aria-label="Delete account"
                onClick={() => {
                  {
                    /* TODO: On a connection deletion, the user can have 3 options. Leave all scheduled posts as is, reassign posts to a different account, or delete all associated with the account. */
                  }
                  showModal({
                    title: "Delete Reddit account connection?",
                    children: (
                      <Stack>
                        <Text>
                          The connection to Reddit account{" "}
                          <Text as="span" fontWeight={"semibold"}>
                            {account.username}
                          </Text>{" "}
                          will be deleted. All content currently scheduled for
                          this account will fail to post unless it is assigned a
                          new account before the scheduled post date.
                        </Text>
                        <Text>This account may be reconnected later.</Text>
                      </Stack>
                    ),
                    action: async (close, setLoading) => {
                      setLoading(true);
                      const [success, response] = await removeRedditAccount(
                        account.username
                      );
                      setLoading(false);
                      if (success) {
                        reloadUserInfo(contextDispatch);
                        generateNotification(
                          {
                            title: "Reddit Account Unlinked",
                            description: `Removed Reddit account "${account.username}" successfully.`,
                            type: NotificationType.Success,
                            hasClose: true,
                          },
                          toast
                        );
                        close();
                      } else {
                        showApiError(
                          toast,
                          "Failed to unlink Reddit account",
                          response
                        );
                      }
                    },
                    actionButtonText: `Delete "${account.username}"`,
                    actionButtonProps: { colorScheme: "red" },
                  });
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
        borderRadius={useBreakpointValue(
          { base: "none", md: "lg" },
          { ssr: false }
        )}
      >
        <Skeleton isLoaded={props.accounts !== undefined}>
          <Stack spacing="5">
            <Box overflowX="auto">
              <RPTable
                rows={props.accounts}
                columns={buildColumns()}
                keyGetter={(row) => row.username}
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
                      label={"Upgrade your plan to link more accounts."}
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
      <MessageLoader />
    </>
  );
};

async function addRedditAccount(toast: ReturnType<typeof useToast>) {
  const [success, response] = await connectRedditAccount();

  if (success) {
    window.location = response.redirect_uri as unknown as Location;
  } else {
    showApiError(toast, "Could not connect Reddit account.", response);
  }
}

type ConnectionError = "denied" | "unknown" | "quota";

function MessageLoader() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  React.useEffect(() => {
    const account = searchParams.get("account");
    const errorCode = searchParams.get("error");
    const errorMessage = errorMessages[errorCode as ConnectionError] ?? null;

    if (account !== null && account.trim() !== "") {
      generateNotification(
        {
          title: "Account Connected",
          description: (
            <Text>
              Successfully connected account{" "}
              <Text as="span" fontWeight={"semibold"}>
                {account}
              </Text>{" "}
              to PostDaddy.
            </Text>
          ),
          type: NotificationType.Success,
          hasClose: true,
        },
        toast
      );
    } else if (errorMessage !== null) {
      generateNotification(
        {
          title: "Account Not Connected",
          description: errorMessage,
          type: NotificationType.Error,
          hasClose: true,
        },
        toast
      );
    }

    if (errorCode !== null || account !== null) {
      searchParams.delete("account");
      searchParams.delete("error");
      setSearchParams(searchParams);
    }
  }, []);

  return null;
}

const errorMessages: Record<ConnectionError, string> = {
  denied: "PostDaddy was denied access to the Reddit account.",
  quota:
    "Cannot link additional Reddit accounts. Upgrade your subscription to link more accounts.",
  unknown:
    "An unknown error occurred while attempting to connect a Reddit account.",
} as const;

function AuthorizationError() {
  return (
    <HStack>
      <Icon color={"red.500"} as={FaExclamationTriangle} />
      <Text fontWeight={"medium"} color={"red.500"}>
        Account must be relinked to PostDaddy.
      </Text>
    </HStack>
  );
}
