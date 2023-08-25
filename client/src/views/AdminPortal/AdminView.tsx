import { Container, Stack } from "@chakra-ui/react";
import React from "react";
import { useApplicationContext } from "../../context/UserInfoContext";
import { NotFoundView } from "../../components/NotFoundView";
import { ServiceRedditAccountSettings } from "./ServiceRedditAccountSettings";
import { setPageTitle } from "../../utils";
import { GrantCompOfferView } from "./GrantCompOfferView";
import { RevokeCompOfferView } from "./RevokeCompOfferView";

export function AdminView() {
  const { user } = useApplicationContext();

  React.useEffect(() => {
    if (user.admin) {
      setPageTitle("Admin Panel");
    }
  }, []);

  if (!user.admin) {
    return <NotFoundView />;
  }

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
