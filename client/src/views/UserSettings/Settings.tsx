import {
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
import { DebugOptions } from "./DebugOptions";

const UserSettings = () => (
  <Flex direction="column" align="stretch" px={10} pb={2}>
    <Stack
      direction={{ base: "column", md: "row" }}
      alignItems={{ base: "flex-start", md: "flex-end" }}
      justify={"space-between"}
      mb={4}
    ></Stack>
    <Tabs variant={"solid-rounded"} size={"md"} isFitted={false}>
      <TabList>
        <Tab>Account Settings</Tab>
        <Tab>Connected Accounts</Tab>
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
          <DebugOptions />
        </TabPanel>
      </TabPanels>
    </Tabs>
    <Stack spacing="12"></Stack>
  </Flex>
);

export default UserSettings;
