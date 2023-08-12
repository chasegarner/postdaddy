import {
  Avatar,
  Box,
  Button,
  ButtonGroup,
  HStack,
  Icon,
  IconButton,
  Menu,
  MenuButton,
  MenuDivider,
  MenuItem,
  MenuList,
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
import { FiRefreshCcw, FiSettings, FiTrash2 } from "react-icons/fi";
import { RPTable, Column } from "../../components/RPTable";
import { showApiError } from "../../context/NotificationContext";
import {
  hasUserMaxxedRedditConnections,
  hasUserMaxxedRedgifsConnections,
  useApplicationContext,
  useDatePreferences,
} from "../../context/UserInfoContext";
import { HeadingGroup } from "./HeadingGroup";
import { DateTime } from "luxon";
import { isTeamSelected } from "../../team";
import { connectRedditAccount, removeRedditAccount } from "../../api/reddit";
import { RedditAccount, RedgifsAccount } from "../../model/app-context";
import { useActionModal } from "../../components/ActionDialog";
import {
  FaEllipsisH,
  FaExclamationTriangle,
  FaHammer,
  FaLink,
} from "react-icons/fa";
import { DeleteRedditAccountModal } from "./DeleteRedditAccountModal";
import { connectRedgifsAccount } from "../../api/redgifs";
import { DeleteRedgifsAccountModal } from "./DeleteRedgifsAccountModal";
import { UpdateRedditAccountSettingsModal } from "./UpdateRedditAccountSettingsModal";
import { formatBillingDate } from "../../utilities/date";
import { useIsDesktop } from "../../hooks/desktop";

export const ConnectedAccountSettings = (props: StackProps) => {
  const appContext = useApplicationContext();
  const teamSelected = isTeamSelected();
  return (
    <Stack spacing={"10"}>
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
        <RedditAccountsTable
          accounts={appContext.context.reddit.accounts}
          readOnly={teamSelected}
        />
      </Stack>
      <Stack as="section" spacing="6" {...props}>
        <HeadingGroup
          title="RedGIFs Accounts"
          description={
            teamSelected
              ? undefined
              : "Connect RedGIFs accounts to automate adult content posts to Reddit."
          }
          size={"xs"}
        />
        <RedgifsAccountsTable
          accounts={appContext.context.redgifs?.accounts ?? []}
          readOnly={teamSelected}
        />
      </Stack>
    </Stack>
  );
};

interface Props {
  accounts: RedditAccount[] | undefined;
  readOnly: boolean;
}

export const RedditAccountsTable = (props: Props) => {
  const isDesktop = useIsDesktop();

  const [connectAccountLoading, setConnectAccountLoading] =
    React.useState(false);

  const appContext = useApplicationContext();
  const timezone = appContext.user.settings.timezone ?? undefined;

  const { pushModal } = useActionModal();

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
    const columns: Column<RedditAccount>[] = isDesktop
      ? [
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
                  <Stack spacing={0}>
                    <Text fontWeight="medium">{account.username}</Text>
                    <Text color="muted">{"u/" + account.username}</Text>
                    {account.linked === false && <AuthorizationError />}
                  </Stack>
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
        ]
      : [
          {
            header: "Account",
            transformer: (account) => {
              return (
                <HStack justify={"space-between"}>
                  <HStack spacing="3">
                    <Avatar
                      src={account.avatar}
                      name={account.username}
                      boxSize="10"
                    />
                    <Stack spacing={0}>
                      <Text fontWeight="medium">{account.username}</Text>
                      <Text color="muted">
                        {"Karma: " +
                          (
                            account.comment_karma + account.link_karma
                          ).toLocaleString()}
                      </Text>
                      {account.linked === false && <AuthorizationError />}
                    </Stack>
                  </HStack>
                  {!props.readOnly && (
                    <Menu>
                      <MenuButton
                        as={IconButton}
                        aria-label={`Options for u/${account.username}`}
                        icon={<FaEllipsisH fontSize="1.25rem" />}
                        variant={"ghost"}
                      />
                      <MenuList>
                        <MenuItem
                          onClick={() =>
                            pushModal(UpdateRedditAccountSettingsModal, {
                              account,
                            })
                          }
                        >
                          Account settings...
                        </MenuItem>
                        {account.linked === false && (
                          <MenuItem
                            onClick={() =>
                              addRedditAccount(setConnectAccountLoading, toast)
                            }
                          >
                            Relink account...
                          </MenuItem>
                        )}
                        <MenuDivider />
                        <MenuItem
                          onClick={() => {
                            pushModal(DeleteRedditAccountModal, { account });
                          }}
                        >
                          Disconnect account...
                        </MenuItem>
                      </MenuList>
                    </Menu>
                  )}
                </HStack>
              );
            },
          },
        ];
    if (isDesktop && !props.readOnly) {
      columns.push({
        header: "",
        transformer: (account) => {
          return (
            <HStack spacing="1">
              <IconButton
                aria-label={`Account settings for u/${account.username}`}
                icon={<FiSettings fontSize="1.25rem" />}
                variant={"ghost"}
                onClick={() =>
                  pushModal(UpdateRedditAccountSettingsModal, { account })
                }
              />
              {account.linked === false && <RelinkButton />}
              <IconButton
                icon={<FiTrash2 fontSize="1.25rem" />}
                variant="ghost"
                aria-label="Delete account"
                onClick={() => {
                  pushModal(DeleteRedditAccountModal, { account });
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
          { ssr: false },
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
                        onClick={() =>
                          addRedditAccount(setConnectAccountLoading, toast)
                        }
                        size={"sm"}
                        isLoading={connectAccountLoading}
                        loadingText={"Connecting to Reddit..."}
                      >
                        Connect Reddit Account{limits}
                      </Button>
                    </Tooltip>
                  </ButtonGroup>
                </HStack>
              </Box>
            )}
          </Stack>
        </Skeleton>
      </Box>
    </>
  );
};

async function addRedditAccount(
  setLoading: (loading: boolean) => void,
  toast: ReturnType<typeof useToast>,
) {
  setLoading(true);
  const [success, response] = await connectRedditAccount();

  if (success) {
    window.location = response.redirect_uri as unknown as Location;
  } else {
    setLoading(false);
    showApiError(toast, "Could not connect Reddit account.", response);
  }
}

interface RedgifsProps {
  accounts: RedgifsAccount[] | undefined;
  readOnly: boolean;
}

export const RedgifsAccountsTable = (props: RedgifsProps) => {
  const isDesktop = useIsDesktop();

  const [connectAccountLoading, setConnectAccountLoading] =
    React.useState(false);

  const appContext = useApplicationContext();

  const { pushModal } = useActionModal();

  const toast = useToast();

  const {
    numberOfConnectedRedgifsAccounts,
    redgifsAccountConnectionLimit,
    accountsMaxed,
  } = hasUserMaxxedRedgifsConnections(appContext);

  const limits =
    redgifsAccountConnectionLimit === null
      ? ""
      : ` (${numberOfConnectedRedgifsAccounts}/${redgifsAccountConnectionLimit})`;

  function buildColumns(): Column<RedgifsAccount>[] {
    const columns: Column<RedgifsAccount>[] = isDesktop
      ? [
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
                    {account.expired === true ||
                      (account.authorized === false && <AuthorizationError />)}
                  </Box>
                </HStack>
              );
            },
          },
          {
            header: "Verified",
            transformer: (account) => {
              return account.verified ? "Yes" : "No";
            },
          },
        ]
      : [
          {
            header: "Account",
            transformer: (account) => {
              return (
                <HStack justify={"space-between"}>
                  <HStack spacing="3">
                    <Avatar
                      src={account.avatar}
                      name={account.username}
                      boxSize="10"
                    />
                    <Stack spacing={0}>
                      <Text fontWeight="medium">{account.username}</Text>
                      <Text color="muted">
                        Verified: {account.verified ? "Yes" : "No"}
                      </Text>
                      {account.expired === true ||
                        (account.authorized === false && (
                          <AuthorizationError />
                        ))}
                    </Stack>
                  </HStack>
                  {!props.readOnly && (
                    <IconButton
                      aria-label={`Options for u/${account.username}`}
                      icon={<FiTrash2 fontSize="1.25rem" />}
                      variant={"ghost"}
                      onClick={() => {
                        pushModal(DeleteRedgifsAccountModal, { account });
                      }}
                    />
                  )}
                </HStack>
              );
            },
          },
        ];
    if (isDesktop && !props.readOnly) {
      columns.push({
        header: "",
        transformer: (account) => {
          return (
            <HStack spacing="1">
              {account.expired === true ||
                (account.authorized === false && (
                  <RefreshConnectionButton account={account} />
                ))}
              <IconButton
                icon={<FiTrash2 fontSize="1.25rem" />}
                variant="ghost"
                aria-label="Delete account"
                onClick={() => {
                  pushModal(DeleteRedgifsAccountModal, { account });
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
          { ssr: false },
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
                        onClick={() =>
                          addRedgifsAccount(setConnectAccountLoading, toast)
                        }
                        size={"sm"}
                        isLoading={connectAccountLoading}
                        loadingText={"Connecting to RedGIFs..."}
                      >
                        Connect RedGIFs Account{limits}
                      </Button>
                    </Tooltip>
                  </ButtonGroup>
                </HStack>
              </Box>
            )}
          </Stack>
        </Skeleton>
      </Box>
    </>
  );
};

async function addRedgifsAccount(
  setLoading: (loading: boolean) => void,
  toast: ReturnType<typeof useToast>,
) {
  setLoading(true);
  const [success, response] = await connectRedgifsAccount();

  if (success) {
    window.location = response.redirect_uri as unknown as Location;
  } else {
    setLoading(false);
    showApiError(toast, "Could not connect Redgifs account.", response);
  }
}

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

function RelinkButton() {
  const toast = useToast();
  const [loading, setLoading] = React.useState(false);
  return (
    <IconButton
      aria-label="Relink"
      icon={<FaHammer />}
      variant={"ghost"}
      onClick={() => addRedditAccount(setLoading, toast)}
      isLoading={loading}
    />
  );
}

interface RefreshButtonProps {
  account: RedgifsAccount;
}

function RefreshConnectionButton(props: RefreshButtonProps) {
  const toast = useToast();
  const { account } = props;
  const [loading, setLoading] = React.useState(false);
  return (
    <Tooltip hasArrow label={`Refresh connection`}>
      <span>
        <IconButton
          aria-label={`Renew connection for RedGIFs account ${account.username}`}
          icon={<FiRefreshCcw />}
          variant={"ghost"}
          onClick={() => addRedgifsAccount(setLoading, toast)}
          isLoading={loading}
        />
      </span>
    </Tooltip>
  );
}
