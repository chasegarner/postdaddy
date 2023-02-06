import {
  Center,
  Grid,
  GridItem,
  Heading,
  Progress,
  Stack,
  Text,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { useApplicationContext } from "../context/UserInfoContext";
import { getMonthFormat } from "../utilities/date";
import { formatBytes } from "../utils";
import { Card } from "./Card";

export function LimitsCard() {
  const appContext = useApplicationContext();
  const scheduledPostCount = appContext.context.reddit.post_stats.scheduled;
  const postLimit = appContext.subscription.limits.reddit.posts;
  const linkedAccountCount = appContext.context.reddit.accounts.length;
  const accountLimit = appContext.subscription.limits.reddit.accounts;
  const usedBytes = appContext.context.file_stats.size;
  const storageBytes = appContext.subscription.limits.storage_bytes;

  return (
    <Card>
      <Center mb={"8"}>
        <Heading size={"xs"}>{getMonthFormat(DateTime.utc())}</Heading>
      </Center>
      <Grid templateColumns={"1fr 4fr"} gap={"5"} alignItems={"center"}>
        <GridItem>
          <Stack align={"center"} direction="row" spacing="2" fontSize="sm">
            <Text fontSize={"sm"} color="emphasized" fontWeight="medium">
              Posts
            </Text>
            {postLimit !== null && (
              <Text color="muted">
                {scheduledPostCount}/{postLimit}
              </Text>
            )}
          </Stack>
        </GridItem>
        <GridItem>
          {postLimit !== null ? (
            <Progress
              value={((scheduledPostCount ?? 0) / (postLimit ?? 1)) * 100}
            />
          ) : (
            "Unlimited 😎"
          )}
        </GridItem>
        <GridItem>
          <Stack align={"center"} direction="row" spacing="2" fontSize="sm">
            <Text
              whiteSpace={"nowrap"}
              fontSize={"sm"}
              color="emphasized"
              fontWeight="medium"
            >
              Linked Accounts
            </Text>
            {accountLimit !== null && (
              <Text color="muted">
                {linkedAccountCount}/{accountLimit}
              </Text>
            )}
          </Stack>
        </GridItem>
        <GridItem>
          {accountLimit !== null ? (
            <Progress
              value={((linkedAccountCount ?? 0) / (accountLimit ?? 1)) * 100}
            />
          ) : (
            "Unlimited 😎"
          )}
        </GridItem>
        <GridItem>
          <Stack align={"center"} direction="row" spacing="2" fontSize="sm">
            <Text
              whiteSpace={"nowrap"}
              fontSize={"sm"}
              color="emphasized"
              fontWeight="medium"
            >
              Storage
            </Text>
            {storageBytes !== null && (
              <Text color="muted">
                {formatBytes(usedBytes)}/{formatBytes(storageBytes)}
              </Text>
            )}
          </Stack>
        </GridItem>
        <GridItem>
          {storageBytes !== null ? (
            <Progress value={((usedBytes ?? 0) / (storageBytes ?? 1)) * 100} />
          ) : (
            "Unlimited 😎"
          )}
        </GridItem>
      </Grid>
    </Card>
  );
}
