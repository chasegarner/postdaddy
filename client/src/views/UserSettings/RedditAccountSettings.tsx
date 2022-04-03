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
  useBreakpointValue,
  useColorModeValue,
} from "@chakra-ui/react";
import * as React from "react";
import { BsPlusLg } from "react-icons/bs";
import { FiTrash2 } from "react-icons/fi";
import RPTable, { Column } from "../../components/RPTable";
import {
  NotificationType,
  useNotificationInfo,
} from "../../context/NotificationContext";
import { RedditAccount, useUserInfo } from "../../context/UserInfoContext";
import { runDeleteRequest, runPostRequest } from "../../utils";
import { HeadingGroup } from "./HeadingGroup";

export const RedditAccountSettings = (props: StackProps) => {
  return (
    <Stack as="section" spacing="6" {...props}>
      <HeadingGroup
        title="Reddit accounts"
        description="Connect accounts to schedule posts"
      />
      <AccountsTable></AccountsTable>
    </Stack>
  );
};

const AccountsTable = () => {
  const isMobile = useBreakpointValue({ base: true, md: false });
  const userData = useUserInfo();
  const numberOfConnectedRedditAccounts =
    userData.state.currentPlan.redditAccounts?.length;
  const redditAccountConnectionLimit =
    userData.state.currentPlan.limits?.redditAccountConnectionLimit;

  const accountsMaxed =
    numberOfConnectedRedditAccounts !== undefined &&
    redditAccountConnectionLimit !== undefined &&
    numberOfConnectedRedditAccounts >= redditAccountConnectionLimit;

  const notifcationInfo = useNotificationInfo();

  return (
    <Box
      bg="bg-surface"
      boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
      borderRadius={useBreakpointValue({ base: "none", md: "lg" })}
    >
      <Skeleton
        isLoaded={userData.state.currentPlan.redditAccounts !== undefined}
      >
        <Stack spacing="5">
          <Box overflowX="auto">
            <RPTable
              rows={userData.state.currentPlan.redditAccounts}
              columns={columns}
              loadingRowCount={3}
            ></RPTable>
          </Box>
          <Box px={{ base: "4", md: "6" }} pb="5">
            <HStack spacing="3" justify="space-between">
              <ButtonGroup
                spacing="3"
                justifyContent="space-between"
                width={{ base: "full", md: "auto" }}
                variant="secondary"
              >
                <Button
                  leftIcon={<BsPlusLg />}
                  variant={"solid"}
                  colorScheme={accountsMaxed ? "gray" : "blue"}
                  //isDisabled={accountsMaxed}
                  onClick={() => addRedditAccount(notifcationInfo)}
                  size={"sm"}
                >
                  Link a Reddit Account ({numberOfConnectedRedditAccounts}/
                  {redditAccountConnectionLimit})
                </Button>
              </ButtonGroup>
            </HStack>
          </Box>
        </Stack>
      </Skeleton>
    </Box>
  );
};

async function addRedditAccount(
  notificationInfo: ReturnType<typeof useNotificationInfo>
) {
  const response = await runPostRequest(
    "https://api.of-tools-beta.xyz/v1/reddit/connect-account"
  );
  if (response.status === 202) {
    window.location = response.body["redirect_uri"];
  } else {
    notificationInfo.dispatch({
      type: "push",
      notification: {
        title: "Error",
        description: response.body,
        type: NotificationType.Error,
        hasClose: true,
      },
    });
    // alert("Request failed:");
  }
}

const columns: Column<RedditAccount>[] = [
  {
    header: "Name",
    transformer: (account) => {
      return (
        <HStack spacing="3">
          <Avatar src={account.avatar} name={account.username} boxSize="10" />
          <Box>
            <Text fontWeight="medium">{account.username}</Text>
            <Text color="muted">{"u/" + account.username}</Text>
          </Box>
        </HStack>
      );
    },
  },
  {
    header: "Status",
    transformer: (account) => {
      return (
        <Badge size="sm" colorScheme={"blue"}>
          {account.username}
        </Badge>
      );
    },
  },
  {
    header: "Email",
    accessor: "username",
  },
  {
    header: "Role",
    accessor: "username",
  },
  {
    header: "",
    transformer: (account) => {
      return (
        <HStack spacing="1">
          <IconButton
            icon={<FiTrash2 fontSize="1.25rem" />}
            variant="ghost"
            aria-label="Delete account"
            onClick={() =>
              runDeleteRequest(
                "https://api.of-tools-beta.xyz/v1/reddit/account",
                {
                  account: account.username,
                }
              )
            }
          />
        </HStack>
      );
    },
  },
];
