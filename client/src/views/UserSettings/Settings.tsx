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
import { PersonalDetails } from "./Preferences/UserDetails/PersonalDetails";
import { ConnectedAccountSettings } from "./Social/ConnectedAccountSettings";
import { AccountPreferences } from "./Preferences/AccountPreferences";
import { SubscriptionSettings } from "./SubscriptionSettings";
import { useLocation, useNavigate } from "react-router-dom";
import { Paths } from "@/routes";
import { DangerZoneSettings } from "./Preferences/Privacy/DangerZoneSettings";
import { setPageTitle } from "@/utilities/title";
import { EmailPreferences } from "./Preferences/EmailPreferences";
import { useApplicationData } from "@/context/ApplicationStateContext";

const TabToPath: Partial<Record<Paths, number>> = {
  [Paths.UserPreferences]: 0,
  [Paths.ConnectedAccounts]: 1,
  // [Paths.Teams]: 2,
  [Paths.Subscription]: 2,
};

const tabToPageTitle: Partial<Record<Paths, string>> = {
  [Paths.Settings]: "Settings",
  [Paths.UserPreferences]: "Settings",
  [Paths.ConnectedAccounts]: "Connected Accounts",
  [Paths.Subscription]: "Manage Subscription",
  [Paths.Teams]: "Teams and Invites",
};

function UserSettings() {
  const location = useLocation();
  const navigate = useNavigate();
  const [tabIndex, setTabIndex] = React.useState<number | undefined>();
  const appData = useApplicationData();
  // const inviteCount = getInviteCount(applicationState);

  function handleTabChange(index: number) {
    if (index === 0) {
      navigate(Paths.UserPreferences);
    } else if (index === 1) {
      navigate(Paths.ConnectedAccounts);
      // } else if (index === 2) {
      //   navigate(Paths.Teams);
    } else if (index === 2) {
      navigate(Paths.Subscription);
    }
  }

  React.useEffect(() => {
    setPageTitle(tabToPageTitle[location.pathname as Paths] ?? "Settings");
    setTabIndex(TabToPath[location.pathname as Paths]);
  }, [tabIndex, location]);

  return (
    <Container maxW="7xl" my={8}>
      <Tabs
        index={tabIndex}
        isFitted={false}
        onChange={handleTabChange}
        size="md"
        variant="solid-rounded"
      >
        <TabList>
          <Tab>Settings</Tab>
          <Tab>Accounts</Tab>
          {/* <Tab>
            Teams &amp; Invites{" "}
            {inviteCount > 0 && (
              <Badge colorScheme={"blue"} ml={2}>
                {inviteCount}
              </Badge>
            )}
          </Tab> */}
          <Tab>Subscription</Tab>
        </TabList>
        <Divider mb={6} mt={5} />
        <TabPanels>
          <TabPanel>
            <Stack spacing="10">
              <PersonalDetails />
              <AccountPreferences />
              {appData.features.email_marketing && <EmailPreferences />}
              <DangerZoneSettings />
            </Stack>
          </TabPanel>
          <TabPanel>
            <ConnectedAccountSettings />
          </TabPanel>
          {/* <TabPanel>
            <TeamSettings />
          </TabPanel> */}
          <TabPanel>
            <SubscriptionSettings />
          </TabPanel>
        </TabPanels>
      </Tabs>
      <Stack spacing="12" />
    </Container>
  );
}

export default UserSettings;
