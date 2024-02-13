import React from "react";
import { TikTokAccount } from "../../../../model/app-context";
import { useIsDesktop } from "../../../../hooks/desktop";
import { useSearchParams } from "react-router-dom";
import { useApplicationContext } from "../../../../context/UserInfoContext";
import { useActionModal } from "../../../../components/ActionDialog";
import {
  Avatar,
  Box,
  Button,
  ButtonGroup,
  HStack,
  IconButton,
  Skeleton,
  Stack,
  Text,
  Tooltip,
  useBreakpointValue,
  useColorModeValue,
  useToast,
} from "@chakra-ui/react";
import { connectTikTokAccount } from "../../../../api/tiktok";
import { showErrorNotification } from "../../../../context/NotificationContext";
import RpTable, { Column } from "../../../../components/BaseTable";
import { BsPlusLg } from "react-icons/bs";
import { FiRefreshCcw, FiTrash2 } from "react-icons/fi";
import { AuthorizationError } from "../common";
import { DeleteTikTokAccountModal } from "./DeleteTikTokAccountModal";

interface Props {
  accounts: TikTokAccount[] | undefined;
  readOnly: boolean;
}

export function TikTokAccountsTable(props: Props) {
  const isDesktop = useIsDesktop();
  const [searchParams, setSearchParams] = useSearchParams();

  const [connectAccountLoading, setConnectAccountLoading] =
    React.useState(false);

  const appContext = useApplicationContext();

  const { pushModal } = useActionModal();

  const toast = useToast();

  // TODO
  const numberOfConnectedAccounts =
    appContext.context.tiktok?.accounts.length ?? 0;
  const accountConnectionLimit = null;
  const accountsMaxxed = false;

  const limits =
    accountConnectionLimit === null
      ? ""
      : ` (${numberOfConnectedAccounts}/${accountConnectionLimit})`;

  function buildColumns(): Column<TikTokAccount>[] {
    const columns: Column<TikTokAccount>[] = isDesktop
      ? [
          {
            header: "Name",
            transformer: (account) => (
              <HStack spacing="3">
                <Avatar boxSize="10" name={account.name} src={account.avatar} />
                <Box>
                  <Text fontWeight="medium">{account.name}</Text>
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
                    name={account.name}
                    src={account.avatar}
                  />
                  <Stack spacing={0}>
                    <Text fontWeight="medium">{account.name}</Text>
                    <Text color="muted">
                      Verified: {account.verified ? "Yes" : "No"}
                    </Text>
                    {account.expired === true ||
                      (account.authorized === false && <AuthorizationError />)}
                  </Stack>
                </HStack>
                {!props.readOnly && (
                  <IconButton
                    aria-label={`Options for ${account.name}`}
                    icon={<FiTrash2 fontSize="1.25rem" />}
                    onClick={() => {
                      pushModal(DeleteTikTokAccountModal, { account });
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
                pushModal(DeleteTikTokAccountModal, { account });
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
              keyGetter={(row) => row.id}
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
                    isDisabled={!accountsMaxxed}
                    label="Upgrade your plan to link more accounts."
                    mt="1"
                    shouldWrapChildren
                  >
                    <Button
                      isDisabled={accountsMaxxed}
                      isLoading={connectAccountLoading}
                      leftIcon={<BsPlusLg />}
                      loadingText="Connecting to TikTok..."
                      onClick={() =>
                        addTikTokAccount(setConnectAccountLoading, toast)
                      }
                      size="sm"
                      variant="solid"
                    >
                      Connect TikTok Account{limits}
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

async function addTikTokAccount(
  setLoading: (loading: boolean) => void,
  toast: ReturnType<typeof useToast>,
) {
  setLoading(true);
  const [success, response] = await connectTikTokAccount();

  if (success) {
    window.location.href = response.redirect_uri;
  } else {
    setLoading(false);
    showErrorNotification(toast, "Could not connect TikTok account.", response);
  }
}

interface RefreshButtonProps {
  account: TikTokAccount;
}

function RefreshConnectionButton(props: RefreshButtonProps) {
  const toast = useToast();
  const { account } = props;
  const [loading, setLoading] = React.useState(false);
  return (
    <Tooltip label="Refresh connection">
      <span>
        <IconButton
          aria-label={`Renew connection for TikTok account ${account.name}`}
          icon={<FiRefreshCcw />}
          isLoading={loading}
          onClick={() => addTikTokAccount(setLoading, toast)}
          variant="ghost"
        />
      </span>
    </Tooltip>
  );
}
