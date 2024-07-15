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
import React from "react";
import { useApplicationData } from "../../context/ApplicationStateContext";
import { NotFoundView } from "../../components/NotFoundView";
import { ServiceRedditAccountSettings } from "./ServiceRedditAccountSettings";
import { GrantCompOfferView } from "./GrantCompOfferView";
import { RevokeCompOfferView } from "./RevokeCompOfferView";
import { setAdminPageTitle } from "../../utilities/title";
import { UuidLookup } from "./components/UuidLookup";
import { BanControl } from "./components/BanControl";
import { LockSubscriptionPricingTierView } from "./LockSubscriptionPricingTierView";
import { RevokeSubscriptionPricingTierView } from "./RevokeSubscriptionPricingTierView";

export function AdminView() {
  const { user } = useApplicationData();

  if (!user.admin) {
    return <NotFoundView />;
  }

  return <_AdminView />;
}

export function _AdminView() {
  React.useEffect(() => {
    setAdminPageTitle("Admin Panel");
  }, []);

  return (
    <Container maxW="7xl" my={8}>
      <Tabs isFitted={false} size="md" variant="solid-rounded">
        <TabList>
          <Tab>Users</Tab>
          <Tab>Service Config</Tab>
          <Tab>Pricing/Comps</Tab>
        </TabList>
        <Divider mb={6} mt={5} />
        <TabPanels>
          <TabPanel>
            <Stack spacing={10}>
              <UuidLookup />
              <BanControl />
            </Stack>
          </TabPanel>
          <TabPanel>
            <Stack spacing={10}>
              <ServiceRedditAccountSettings />
            </Stack>
          </TabPanel>
          <TabPanel>
            <Stack spacing={10}>
              <LockSubscriptionPricingTierView />
              <RevokeSubscriptionPricingTierView />
              <GrantCompOfferView />
              <RevokeCompOfferView />
            </Stack>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </Container>
  );
}
