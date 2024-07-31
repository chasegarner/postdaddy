import {
  Container,
  Grid,
  GridItem,
  HStack,
  Heading,
  Select,
  Stack,
  Text,
} from "@chakra-ui/react";
import React from "react";
import { useIsDesktop } from "../../hooks/desktop";
import { SubredditCard } from "./components/SubredditCard";
import { Controls } from "./components/Controls";

export function SubredditOrganizerView() {
  const isDesktop = useIsDesktop();

  return (
    <Container
      maxW={isDesktop ? "7xl" : undefined}
      my={isDesktop ? 8 : 6}
      px={isDesktop ? 16 : undefined}
      width={isDesktop ? undefined : "100%"}
    >
      <Stack spacing={8}>
        <HStack justify={"space-between"}>
          {isDesktop && <Heading size="sm">Subreddit Organizer</Heading>}
          <Controls />
        </HStack>
        <HStack spacing={6}>
          <Text flexShrink={0}>For account:</Text>
          <Select backgroundColor={"white"}>
            <option>Account 1</option>
          </Select>
        </HStack>
        <Grid
          gap={6}
          gridAutoRows="1fr"
          templateColumns={isDesktop ? "1fr 1fr 1fr" : "1fr 1fr"}
        >
          <GridItem>
            <SubredditCard />
          </GridItem>
          <GridItem>
            <SubredditCard />
          </GridItem>
          <GridItem>
            <SubredditCard />
          </GridItem>
        </Grid>
      </Stack>
    </Container>
  );
}
