import { Container, Stack } from "@chakra-ui/react";
import React from "react";
import { useApplicationContext } from "../../context/UserInfoContext";
import { NotFoundView } from "../../components/NotFoundView";
import { ServiceRedditAccountSettings } from "./ServiceRedditAccountSettings";
import { setPageTitle } from "../../utils";

export function AdminView() {
  const { user } = useApplicationContext();

  if (!user.admin) {
    return <NotFoundView />;
  }

  React.useEffect(() => {
    setPageTitle("Admin Panel");
  }, []);

  return (
    <Container my={8} maxW={"7xl"}>
      <Stack spacing={10}>
        <ServiceRedditAccountSettings />
      </Stack>
    </Container>
  );
}
