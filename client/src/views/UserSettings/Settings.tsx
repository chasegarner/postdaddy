import {
  Badge,
  Divider,
  Flex,
  Stack,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Text,
} from "@chakra-ui/react";
import * as React from "react";
import { PersonalDetails } from "./PersonalDetails";
import { DangerZoneSettings } from "./DangerZoneSettings";
import { RedditAccountSettings } from "./RedditAccountSettings";
import { AccountPreferences } from "./AccountPreferences";
import { SubscriptionSettings } from "./SubscriptionSettings";
import { useLocation, useNavigate } from "react-router-dom";
import { Paths } from "../../routes";
import { TeamSettings } from "./TeamSettings";
import {
  getInviteCount,
  hasPendingInvites,
  useUserInfo,
} from "../../context/UserInfoContext";

const TabToPath: Partial<Record<Paths, number>> = {
  [Paths.UserPreferences]: 0,
  [Paths.RedditAccounts]: 1,
  [Paths.Teams]: 2,
  [Paths.Subscription]: 3,
};

const UserSettings = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [tabIndex, setTabIndex] = React.useState<number | undefined>();
  const userInfo = useUserInfo();
  const inviteCount = getInviteCount(userInfo.state);

  function handleTabChange(index: number) {
    if (index === 0) {
      navigate(Paths.UserPreferences);
    } else if (index === 1) {
      navigate(Paths.RedditAccounts);
    } else if (index === 2) {
      navigate(Paths.Teams);
    } else if (index == 3) {
      navigate(Paths.Subscription);
    }
  }

  React.useEffect(() => {
    setTabIndex(TabToPath[location.pathname as Paths]);
  }, [tabIndex, location]);

  return (
    <Flex direction="column" align="stretch" px={10} pb={2}>
      <Stack
        direction={{ base: "column", md: "row" }}
        alignItems={{ base: "flex-start", md: "flex-end" }}
        justify={"space-between"}
        mb={4}
      ></Stack>
      <Tabs
        index={tabIndex}
        onChange={handleTabChange}
        variant={"solid-rounded"}
        size={"md"}
        isFitted={false}
      >
        <TabList>
          <Tab>Account Settings</Tab>
          <Tab>Connected Accounts</Tab>
          <Tab>
            Teams &amp; Invites{" "}
            {inviteCount > 0 && (
              <Badge colorScheme={"blue"} ml={2}>
                {inviteCount}
              </Badge>
            )}
          </Tab>
          <Tab>Subscription</Tab>
        </TabList>
        <Divider mt={5} mb={6} />
        <TabPanels>
          <TabPanel>
            <Stack spacing="10">
              <PersonalDetails />
              <AccountPreferences />
              <DangerZoneSettings />
            </Stack>
          </TabPanel>
          <TabPanel>
            <RedditAccountSettings />
          </TabPanel>
          <TabPanel>
            <TeamSettings />
          </TabPanel>
          <TabPanel>
            <SubscriptionSettings />
          </TabPanel>
        </TabPanels>
      </Tabs>
      <Stack spacing="12"></Stack>
    </Flex>
  );
};

export default UserSettings;
