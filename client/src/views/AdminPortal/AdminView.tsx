import { Container, Stack } from "@chakra-ui/react";
import React from "react";
import { useApplicationContext } from "../../context/UserInfoContext";
import { NotFoundView } from "../../components/NotFoundView";
import { ServiceRedditAccountSettings } from "./ServiceRedditAccountSettings";
import { GrantCompOfferView } from "./GrantCompOfferView";
import { RevokeCompOfferView } from "./RevokeCompOfferView";
import { setAdminPageTitle, setPageTitle } from "../../utilities/title";

export function AdminView() {
  const { user } = useApplicationContext();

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
      <Stack spacing={10}>
        <ServiceRedditAccountSettings />
        <GrantCompOfferView />
        <RevokeCompOfferView />
      </Stack>
    </Container>
  );
}
