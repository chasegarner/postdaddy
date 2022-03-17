import React from "react";
import {
  Button,
  ButtonGroup,
  Divider,
  Flex,
  Heading,
  HStack,
  Text,
} from "@chakra-ui/react";
import { Header } from "./ContentHeader";
import { Stats } from "./Stats";
import { CompletedContentTable, ScheduledContentTable } from "./Tables";
import { ReusableContent } from "../../model/posts";

interface Props {
  content?: ReusableContent; // Use loadable here, if carrying on with that
}

export function ContentOverview() {
  return (
    <Flex direction="column" align="stretch" px={10} py={2}>
      <Header></Header>
      <Divider mb={6} />
      <Stats></Stats>
      <Heading size={"sm"}>Upcoming Posts</Heading>
      <ScheduledContentTable></ScheduledContentTable>
      <Heading size={"sm"}>Completed Posts</Heading>
      <CompletedContentTable></CompletedContentTable>
    </Flex>
  );
}
