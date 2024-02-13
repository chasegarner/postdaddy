import {
  Avatar,
  Box,
  Button,
  ButtonGroup,
  HStack,
  Icon,
  IconButton,
  Link,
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
import { RpTable, Column } from "../../components/BaseTable";
import { showErrorNotification } from "../../context/NotificationContext";
import {
  hasUserMaxxedRedditConnections,
  hasUserMaxxedRedgifsConnections,
  useApplicationContext,
} from "../../context/UserInfoContext";
import { HeadingGroup } from "./HeadingGroup";
import { DateTime } from "luxon";
import { isTeamSelected } from "../../team";
import { connectRedditAccount } from "../../api/reddit";
import { RedditAccount, RedgifsAccount } from "../../model/app-context";
import { useActionModal } from "../../components/ActionDialog";
import {
  FaEllipsisH,
  FaExclamationTriangle,
  FaExternalLinkAlt,
  FaLink,
} from "react-icons/fa";
import { DeleteRedditAccountModal } from "./DeleteRedditAccountModal";
import { connectRedgifsAccount } from "../../api/redgifs";
import { DeleteRedgifsAccountModal } from "./DeleteRedgifsAccountModal";
import { UpdateRedditAccountSettingsModal } from "./UpdateRedditAccountSettingsModal";
import { useIsDesktop } from "../../hooks/desktop";
import { ConnectedAccountsUpgradeBanner } from "../../components/marketing/ConnectedAccountsUpgradeBanner";
import { HelpPaths } from "../../routes";
import { useSearchParams } from "react-router-dom";
import { LinkRedgifsAccountModal } from "./LinkRedgifsAccountModal";

export function ConnectedAccountSettings(props: StackProps) {
  const appContext = useApplicationContext();
  const teamSelected = isTeamSelected();
  return (
    <Stack spacing="10">
      <ConnectedAccountsUpgradeBanner />
      <Stack as="section" spacing="6" {...props}>
        <HeadingGroup
          description={
            teamSelected
              ? undefined
              : "Connect accounts to schedule content. Go to Reddit.com and sign into the account that you want to link, then return to this page to link the account."
          }
          size="xs"
          title="Reddit Accounts"
        />
        <RedditAccountsTable
          accounts={appContext.context.reddit.accounts}
          readOnly={teamSelected}
        />
      </Stack>
      <Stack as="section" spacing="6" {...props}>
        <HeadingGroup
          description={
            teamSelected
              ? undefined
              : "Connect RedGIFs accounts to automate adult content posts to Reddit."
          }
          size="xs"
          title="RedGIFs Accounts"
        />
        <RedgifsAccountsTable
          accounts={appContext.context.redgifs?.accounts ?? []}
          readOnly={teamSelected}
        />
      </Stack>
      {appContext.experiments?.includes("tiktok") && (
        <Stack as="section" spacing="6" {...props}>
          <HeadingGroup
            description={
              teamSelected
                ? undefined
                : "Schedule videos and photos to TikTok. Go to TikTok.com and sign into the account you want to link, then return to this page to link the account."
            }
            size="xs"
            title="TikTok Accounts"
          />
          <Text>TikTok accounts will appear here...</Text>
        </Stack>
      )}
    </Stack>
  );
}

interface Props {
  accounts: RedditAccount[] | undefined;
  readOnly: boolean;
}

export function RedditAccountsTable(props: Props) {
  const isDesktop = useIsDesktop();

  const [connectAccountLoading, setConnectAccountLoading] =
    React.useState(false);

  const showRelinkModal = React.useCallback(
    useRelinkAccountModal(setConnectAccountLoading),
    [setConnectAccountLoading],
  );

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
            transformer: (account) => (
              <HStack spacing="3">
                <Avatar
                  boxSize="10"
                  name={account.username}
                  src={account.avatar}
                />
                <Stack spacing={0}>
                  <Text fontWeight="medium">{account.username}</Text>
                  <Text color="muted">{`u/${account.username}`}</Text>
                  {account.linked === false && <AuthorizationError />}
                </Stack>
              </HStack>
            ),
          },
          {
            header: "Account Created",
            transformer: (account) => {
              const date = DateTime.fromISO(account.date_created)
                .setZone(timezone)
                .setLocale(navigator.language);
              const durationAgo = date.toRelative();
              return durationAgo === null
                ? date.toLocaleString(DateTime.DATE_FULL)
                : durationAgo;
            },
          },
          {
            header: "Total Karma",
            transformer: (account) =>
              `${(
                account.comment_karma + account.link_karma
              ).toLocaleString()}`,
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
            transformer: (account) => (
              <HStack justify="space-between">
                <HStack spacing="3">
                  <Avatar
                    boxSize="10"
                    name={account.username}
                    src={account.avatar}
                  />
                  <Stack spacing={0}>
                    <Text fontWeight="medium">{account.username}</Text>
                    <Text color="muted">
                      {`Karma: ${(
                        account.comment_karma + account.link_karma
                      ).toLocaleString()}`}
                    </Text>
                    {account.linked === false && <AuthorizationError />}
                  </Stack>
                </HStack>
                {!props.readOnly && (
                  <Menu>
                    <MenuButton
                      aria-label={`Options for u/${account.username}`}
                      as={IconButton}
                      icon={<FaEllipsisH fontSize="1.25rem" />}
                      variant="ghost"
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
                          onClick={() => showRelinkModal(account.username)}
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
            ),
          },
        ];
    if (isDesktop && !props.readOnly) {
      columns.push({
        header: "",
        transformer: (account) => (
          <HStack spacing="1">
            <IconButton
              aria-label={`Account settings for u/${account.username}`}
              icon={<FiSettings fontSize="1.25rem" />}
              onClick={() =>
                pushModal(UpdateRedditAccountSettingsModal, { account })
              }
              variant="ghost"
            />
            {account.linked === false && (
              <RelinkButton accountName={account.username} />
            )}
            <IconButton
              aria-label="Delete account"
              icon={<FiTrash2 fontSize="1.25rem" />}
              onClick={() => {
                pushModal(DeleteRedditAccountModal, { account });
              }}
              variant="ghost"
            />
          </HStack>
        ),
      });
    }
    return columns;
  }

  return (
    <Box
      bg="bg-surface"
      borderRadius={useBreakpointValue(
        { base: "none", md: "lg" },
        { ssr: false },
      )}
      boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
    >
      <Skeleton isLoaded={props.accounts !== undefined}>
        <Stack spacing="5">
          <Box overflowX="auto">
            <RpTable
              columns={buildColumns()}
              keyGetter={(row) => row.username}
              loadingRowCount={3}
              rows={props.accounts}
            />
          </Box>
          {!props.readOnly && (
            <Box pb="5" px={{ base: "4", md: "6" }}>
              <HStack justify="space-between" spacing="3">
                <ButtonGroup
                  justifyContent="space-between"
                  spacing="3"
                  variant="secondary"
                  width={{ base: "full", md: "auto" }}
                >
                  <Tooltip
                    fontSize="sm"
                    isDisabled={!accountsMaxed}
                    label="Upgrade your plan to link more accounts."
                    mt="1"
                    shouldWrapChildren
                  >
                    <Button
                      isDisabled={accountsMaxed}
                      isLoading={connectAccountLoading}
                      leftIcon={<BsPlusLg />}
                      loadingText="Connecting to Reddit..."
                      onClick={() =>
                        addRedditAccount(setConnectAccountLoading, toast)
                      }
                      size="sm"
                      variant="solid"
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
  );
}

async function addRedditAccount(
  setLoading: (loading: boolean) => void,
  toast: ReturnType<typeof useToast>,
) {
  setLoading(true);
  const [success, response] = await connectRedditAccount();

  if (success) {
    window.location.href = response.redirect_uri;
  } else {
    setLoading(false);
    showErrorNotification(toast, "Could not connect Reddit account.", response);
  }
}

interface RedgifsProps {
  accounts: RedgifsAccount[] | undefined;
  readOnly: boolean;
}

export function RedgifsAccountsTable(props: RedgifsProps) {
  const isDesktop = useIsDesktop();
  const [searchParams, setSearchParams] = useSearchParams();

  const [connectAccountLoading, setConnectAccountLoading] =
    React.useState(false);

  const appContext = useApplicationContext();

  const { pushModal } = useActionModal();

  const toast = useToast();

  const connectRedgifsAccountFn = useConnectRedgifsAccountModal(
    setConnectAccountLoading,
  );

  React.useEffect(() => {
    const connectedRedgifsAccount = searchParams.get("redgifs_account");
    if (connectedRedgifsAccount !== null) {
      pushModal(LinkRedgifsAccountModal, {
        redgifsAccountName: connectedRedgifsAccount,
      });
    }
  }, []);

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
            transformer: (account) => (
              <HStack spacing="3">
                <Avatar
                  boxSize="10"
                  name={account.username}
                  src={account.avatar}
                />
                <Box>
                  <Text fontWeight="medium">{account.username}</Text>
                  {account.expired === true ||
                    (account.authorized === false && <AuthorizationError />)}
                </Box>
              </HStack>
            ),
          },
          {
            header: "Verified",
            transformer: (account) => (account.verified ? "Yes" : "No"),
          },
        ]
      : [
          {
            header: "Account",
            transformer: (account) => (
              <HStack justify="space-between">
                <HStack spacing="3">
                  <Avatar
                    boxSize="10"
                    name={account.username}
                    src={account.avatar}
                  />
                  <Stack spacing={0}>
                    <Text fontWeight="medium">{account.username}</Text>
                    <Text color="muted">
                      Verified: {account.verified ? "Yes" : "No"}
                    </Text>
                    {account.expired === true ||
                      (account.authorized === false && <AuthorizationError />)}
                  </Stack>
                </HStack>
                {!props.readOnly && (
                  <IconButton
                    aria-label={`Options for u/${account.username}`}
                    icon={<FiTrash2 fontSize="1.25rem" />}
                    onClick={() => {
                      pushModal(DeleteRedgifsAccountModal, { account });
                    }}
                    variant="ghost"
                  />
                )}
              </HStack>
            ),
          },
        ];
    if (isDesktop && !props.readOnly) {
      columns.push({
        header: "",
        transformer: (account) => (
          <HStack spacing="1">
            {account.expired === true ||
              (account.authorized === false && (
                <RefreshConnectionButton account={account} />
              ))}
            <IconButton
              aria-label="Delete account"
              icon={<FiTrash2 fontSize="1.25rem" />}
              onClick={() => {
                pushModal(DeleteRedgifsAccountModal, { account });
              }}
              variant="ghost"
            />
          </HStack>
        ),
      });
    }
    return columns;
  }

  return (
    <Box
      bg="bg-surface"
      borderRadius={useBreakpointValue(
        { base: "none", md: "lg" },
        { ssr: false },
      )}
      boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
    >
      <Skeleton isLoaded={props.accounts !== undefined}>
        <Stack spacing="5">
          <Box overflowX="auto">
            <RpTable
              columns={buildColumns()}
              keyGetter={(row) => row.username}
              loadingRowCount={3}
              rows={props.accounts}
            />
          </Box>
          {!props.readOnly && (
            <Box pb="5" px={{ base: "4", md: "6" }}>
              <HStack justify="space-between" spacing="3">
                <ButtonGroup
                  justifyContent="space-between"
                  spacing="3"
                  variant="secondary"
                  width={{ base: "full", md: "auto" }}
                >
                  <Tooltip
                    fontSize="sm"
                    isDisabled={!accountsMaxed}
                    label="Upgrade your plan to link more accounts."
                    mt="1"
                    shouldWrapChildren
                  >
                    <Button
                      isDisabled={accountsMaxed}
                      isLoading={connectAccountLoading}
                      leftIcon={<BsPlusLg />}
                      loadingText="Connecting to RedGIFs..."
                      onClick={() => connectRedgifsAccountFn()}
                      size="sm"
                      variant="solid"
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
  );
}

async function addRedgifsAccount(
  setLoading: (loading: boolean) => void,
  toast: ReturnType<typeof useToast>,
) {
  setLoading(true);
  const [success, response] = await connectRedgifsAccount();

  if (success) {
    window.location.href = response.redirect_uri;
  } else {
    setLoading(false);
    showErrorNotification(
      toast,
      "Could not connect Redgifs account.",
      response,
    );
  }
}

function AuthorizationError() {
  const isDesktop = useIsDesktop();
  return (
    <HStack>
      <Icon as={FaExclamationTriangle} color="red.500" />
      <Text color="red.500" fontWeight="medium">
        {isDesktop
          ? "Account must be relinked to PostDaddy"
          : "Relink required"}
      </Text>
    </HStack>
  );
}

function useRelinkAccountModal(setLoading: (value: boolean) => void) {
  const toast = useToast();
  const { showModal } = useActionModal();

  return (accountName: string) =>
    showModal({
      title: "Relink Account",
      children: (
        <Stack>
          <Text>
            This will relink your deauthorized Reddit account to PostDaddy.
          </Text>
          <Text>
            Ensure that you're logged into{" "}
            <Text fontWeight={"semibold"} as="span">
              u/{accountName}
            </Text>{" "}
            on Reddit.com in this browser, then click "Continue".
          </Text>
        </Stack>
      ),
      actionButtonText: "Continue",
      action: (close, _setLoading) => {
        close();
        addRedditAccount(setLoading, toast);
      },
      tertiaryButton: {
        title: "Help",
        action: () =>
          window.open(HelpPaths.RedditAccountDeauthorized, "_blank"),
      },
    });
}

function useConnectRedgifsAccountModal(setLoading: (value: boolean) => void) {
  const { showModal } = useActionModal();
  const toast = useToast();

  return () =>
    showModal({
      title: "Connect RedGIFs Account",
      children: (
        <Stack spacing={3}>
          <Text>
            You'll be prompted to connect a RedGIFs account to PostDaddy.
          </Text>
          <Text>
            RedGIFs is a third-party website for hosting short form adult
            content. To post adult videos to Reddit with PostDaddy, you must
            connect a RedGIFs account.
          </Text>
          <Link
            fontWeight={"medium"}
            color={"blue.500"}
            href={HelpPaths.ContentManagerRedditHosts}
            isExternal
          >
            <HStack>
              <Text>
                Learn more about where PostDaddy uploads content for your posts.
              </Text>
              <Icon as={FaExternalLinkAlt}></Icon>
            </HStack>
          </Link>
        </Stack>
      ),
      actionButtonText: "Continue to RedGIFs.com",
      action: (close, _setLoading) => {
        close();
        addRedgifsAccount(setLoading, toast);
      },
    });
}

function RelinkButton(props: { accountName: string }) {
  const [loading, setLoading] = React.useState(false);
  const showRelinkModal = React.useCallback(useRelinkAccountModal(setLoading), [
    setLoading,
  ]);
  return (
    <IconButton
      aria-label="Relink"
      icon={<FaLink />}
      color="red.500"
      isLoading={loading}
      onClick={() => showRelinkModal(props.accountName)}
      variant="ghost"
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
    <Tooltip label="Refresh connection">
      <span>
        <IconButton
          aria-label={`Renew connection for RedGIFs account ${account.username}`}
          icon={<FiRefreshCcw />}
          isLoading={loading}
          onClick={() => addRedgifsAccount(setLoading, toast)}
          variant="ghost"
        />
      </span>
    </Tooltip>
  );
}
