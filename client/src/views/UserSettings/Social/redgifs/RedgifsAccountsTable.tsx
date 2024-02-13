import React from "react";
import { RedgifsAccount } from "../../../../model/app-context";
import { useIsDesktop } from "../../../../hooks/desktop";
import { useSearchParams } from "react-router-dom";
import {
  hasUserMaxxedRedgifsConnections,
  useApplicationContext,
} from "../../../../context/UserInfoContext";
import { useActionModal } from "../../../../components/ActionDialog";
import {
  Avatar,
  Box,
  Button,
  ButtonGroup,
  HStack,
  Icon,
  IconButton,
  Link,
  Skeleton,
  Stack,
  Text,
  Tooltip,
  useBreakpointValue,
  useColorModeValue,
  useToast,
} from "@chakra-ui/react";
import { HelpPaths } from "../../../../routes";
import { FaExternalLinkAlt } from "react-icons/fa";
import { connectRedgifsAccount } from "../../../../api/redgifs";
import { showErrorNotification } from "../../../../context/NotificationContext";
import RpTable, { Column } from "../../../../components/BaseTable";
import { LinkRedgifsAccountModal } from "./LinkRedgifsAccountModal";
import { DeleteRedgifsAccountModal } from "./DeleteRedgifsAccountModal";
import { FiRefreshCcw, FiTrash2 } from "react-icons/fi";
import { BsPlusLg } from "react-icons/bs";
import { AuthorizationError } from "../common";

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
                    aria-label={`Options for ${account.username}`}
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
