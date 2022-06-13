import {
  Avatar,
  Badge,
  Box,
  Button,
  Divider,
  Flex,
  HStack,
  IconButton,
  Stack,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Text,
  useBreakpointValue,
  useColorModeValue,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { FiEdit3, FiPause } from "react-icons/fi";
import DialogBox from "../../components/DialogBox";
import RPTable, { Column } from "../../components/RPTable";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import { useUserInfo } from "../../context/UserInfoContext";
import { runGetRequest } from "../../utils";
import { HeadingGroup } from "../UserSettings/HeadingGroup";

interface AutoResponder {
  account: string;
  avatar: string;
  status_dm: boolean;
  status_reply: boolean;
  messages_sent: number;
}

export function AutoResponderView() {
  const userInfo = useUserInfo();
  const toast = useToast();

  const configureAutoResponder = useDisclosure();

  return (
    <>
      <Flex direction="column" align="stretch" px={10} py={2}>
        <Stack
          direction={{ base: "column", md: "row" }}
          alignItems={{ base: "flex-start", md: "flex-end" }}
          justify={"space-between"}
          mb={4}
        >
          <HeadingGroup
            title="Auto-Responder"
            description="Repond to post replies and DMs automatically."
          />
        </Stack>
        <Divider mb={6} />
        <Box as="section" py="4">
          <AccountsTable onEditOpen={configureAutoResponder.onOpen} />
        </Box>
      </Flex>
      <DialogBox
        title="Edit AutoResponder Settings"
        isOpen={configureAutoResponder.isOpen}
        onClose={configureAutoResponder.onClose}
      >
        <Tabs isFitted variant="enclosed">
          <TabList mb="1em">
            <Tab>One</Tab>
            <Tab>Two</Tab>
          </TabList>
          <TabPanels>
            <TabPanel>
              <p>one!</p>
            </TabPanel>
            <TabPanel>
              <p>two!</p>
            </TabPanel>
          </TabPanels>
        </Tabs>
      </DialogBox>
    </>
  );
}

interface AccountsTableProps {
  onEditOpen: () => void;
}

const AccountsTable = (props: AccountsTableProps) => {
  const [accountData, setAccountData] = React.useState<
    AutoResponder[] | undefined
  >(undefined);
  const isMobile = useBreakpointValue({ base: true, md: false });
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false);
  const [selectedAccount, setSelectedAccount] = React.useState("");

  const userData = useUserInfo();
  const timezone = userData.state.userInfo.settings?.timezone ?? undefined;

  const toast = useToast();

  async function getAccountAutoResponders() {
    const response = await runGetRequest(
      `https://api.${SERVICE_URL}/v1/reddit/autoresponder`
    );
    if (response.status === 200) {
      setAccountData(response.body);
    } else {
      generateNotification(
        {
          title: "Could not load Auto-Responder data.",
          description: response.body["error"],
          type: NotificationType.Error,
          hasClose: true,
        },
        toast
      );
    }
  }

  React.useEffect(() => {
    getAccountAutoResponders();
  }, []);

  return (
    <>
      <Box
        bg="bg-surface"
        boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
        borderRadius={useBreakpointValue({ base: "none", md: "lg" })}
      >
        <Stack spacing="5">
          <Box overflowX="auto">
            <RPTable
              rows={accountData}
              columns={buildColumns(
                (accountName) => {
                  props.onEditOpen();
                  // setSelectedAccount(accountName);
                },
                () => undefined,
                timezone
              )}
              loadingRowCount={3}
            ></RPTable>
          </Box>
        </Stack>
      </Box>
    </>
  );
};

function buildColumns(
  onClickEdit: (account: string) => void,
  onClickPauseResume: (account: string) => void,
  timezone: string | undefined
): Column<AutoResponder>[] {
  return [
    {
      header: "Reddit Account",
      transformer: (account) => {
        return (
          <HStack spacing="3">
            <Avatar src={account.avatar} name={account.account} boxSize="10" />
            <Box>
              <Text fontWeight="medium">{account.account}</Text>
              <Text color="muted">{"u/" + account.account}</Text>
            </Box>
          </HStack>
        );
      },
    },
    {
      header: "DM Responder",
      transformer: (account) => {
        const on = account.status_dm === true;
        return (
          <Badge size="sm" colorScheme={on ? "green" : "yellow"}>
            {on ? "Enabled" : "Disabled"}
          </Badge>
        );
      },
    },
    {
      header: "Reply Responder",
      transformer: (account) => {
        const on = account.status_reply === true;
        return (
          <Badge size="sm" colorScheme={on ? "green" : "gray"}>
            {on ? "Enabled" : "Disabled"}
          </Badge>
        );
      },
    },
    {
      header: "Messages Sent",
      accessor: "messages_sent",
    },
    {
      header: "",
      transformer: (account) => {
        return (
          <HStack spacing="1">
            <IconButton
              icon={<FiEdit3 fontSize="1.25rem" />}
              variant="ghost"
              aria-label="Edit auto-responder settings"
              onClick={() => onClickEdit(account.account)}
            />
            <IconButton
              icon={<FiPause fontSize="1.25rem" />}
              variant="ghost"
              aria-label="Pause auto-responders"
              onClick={() => onClickPauseResume(account.account)}
            />
          </HStack>
        );
      },
    },
  ];
}
