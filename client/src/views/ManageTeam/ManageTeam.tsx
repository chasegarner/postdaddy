import { Box, Flex, Stack } from "@chakra-ui/react";
import React from "react";
import { Card } from "../../components/Card";
import { HeadingGroup } from "../UserSettings/HeadingGroup";

export function ManageTeam() {
  return (
    <Flex direction="column" align="stretch" px={10} pb={2}>
      <Stack spacing="10">
        <TeamDetails />
      </Stack>
    </Flex>
  );
}

function TeamDetails() {
  return (
    <Stack as="section" spacing="6">
      <HeadingGroup title="Team Details" description="..." size={"xs"} />
      <Card></Card>
    </Stack>
  );
}
