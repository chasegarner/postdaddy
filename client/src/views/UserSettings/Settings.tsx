import {
  Container,
  Divider,
  Stack,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
} from "@chakra-ui/react";
import * as React from "react";
import { PersonalDetails } from "./PersonalDetails";
import { DangerZoneSettings } from "./DangerZoneSettings";
import { RedditAccountSettings } from "./RedditAccountSettings";
import { AccountPreferences } from "./AccountPreferences";
import { SubscriptionSettings } from "./SubscriptionSettings";
import { useLocation, useNavigate } from "react-router-dom";
import { Paths } from "../../routes";
import { useUserInfo } from "../../context/UserInfoContext";
import { setPageTitle } from "../../utils";
import { PrivacySettings } from "./Privacy/PrivacySettings";

const TabToPath: Partial<Record<Paths, number>> = {
  [Paths.UserPreferences]: 0,
  [Paths.RedditAccounts]: 1,
  // [Paths.Teams]: 2,
  [Paths.Subscription]: 2,
  [Paths.Privacy]: 3,
};

const tabToPageTitle: Partial<Record<Paths, string>> = {
  [Paths.Settings]: "Settings",
  [Paths.UserPreferences]: "Settings",
  [Paths.RedditAccounts]: "Connected Accounts",
  [Paths.Subscription]: "Manage Subscription",
  [Paths.Teams]: "Teams and Invites",
  [Paths.Privacy]: "Privacy",
};

const UserSettings = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [tabIndex, setTabIndex] = React.useState<number | undefined>();
  const userInfo = useUserInfo();
  // const inviteCount = getInviteCount(userInfo.state);

  function handleTabChange(index: number) {
    if (index === 0) {
      navigate(Paths.UserPreferences);
    } else if (index === 1) {
      navigate(Paths.RedditAccounts);
      // } else if (index === 2) {
      //   navigate(Paths.Teams);
    } else if (index === 2) {
      navigate(Paths.Subscription);
    } else if (index === 3) {
      navigate(Paths.Privacy);
    }
  }

  React.useEffect(() => {
    setPageTitle(tabToPageTitle[location.pathname as Paths] ?? "Settings");
    setTabIndex(TabToPath[location.pathname as Paths]);
  }, [tabIndex, location]);

  return (
    <Container my={8} maxW={"7xl"}>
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
          {/* <Tab>
            Teams &amp; Invites{" "}
            {inviteCount > 0 && (
              <Badge colorScheme={"blue"} ml={2}>
                {inviteCount}
              </Badge>
            )}
          </Tab> */}
          <Tab>Subscription</Tab>
          <Tab>Privacy</Tab>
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
          {/* <TabPanel>
            <TeamSettings />
          </TabPanel> */}
          <TabPanel>
            <SubscriptionSettings />
          </TabPanel>
          <TabPanel>
            <PrivacySettings />
          </TabPanel>
        </TabPanels>
      </Tabs>
      <Stack spacing="12"></Stack>
    </Container>
  );
};

export default UserSettings;
