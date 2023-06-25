import { Button, Container, HStack, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { Card } from "../../components/Card";
import { useApplicationContext } from "../../context/UserInfoContext";
import { NotFoundView } from "../../components/NotFoundView";

export function AdminView() {
  const { user } = useApplicationContext();

  if (!user.admin) {
    return <NotFoundView />;
  }

  return (
    <Container my={8} maxW={"7xl"}>
      <Stack spacing={10}>
        <Stack as="section" spacing="6">
          <HeadingGroup
            title="Indexing Accounts"
            description="Assign accounts for indexing Reddit."
            size={"xs"}
          />
          <Card>
            <Stack spacing={6}>
              <HStack justify={"space-between"}>
                <Stack spacing={"0.5"}>
                  <Text color="emphasized" fontWeight="medium">
                    Main Account
                  </Text>
                  <Text fontSize={"sm"} color="muted">
                    Account used to perform all Reddit indexing and NSFW
                    subreddit autocomplete.
                  </Text>
                </Stack>
                <Button>Connect</Button>
              </HStack>
              <HStack justify={"space-between"}>
                <Stack spacing={"0.5"}>
                  <Text color="emphasized" fontWeight="medium">
                    SFW Account
                  </Text>
                  <Text fontSize={"sm"} color="muted">
                    Account used to perform SFW subreddit autocomplete.
                  </Text>
                </Stack>
              </HStack>
            </Stack>
          </Card>
        </Stack>
      </Stack>
    </Container>
  );
}
