import {
  Center,
  Grid,
  GridItem,
  Heading,
  Progress,
  Spinner,
  Stack,
  Text,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { FileStats, getFileStats } from "../api/context";
import { useApplicationContext } from "../context/UserInfoContext";
import { getMonthFormat } from "../utilities/date";
import { formatBytes } from "../utils";
import { Card } from "./Card";
import { useIsDesktop } from "../hooks/desktop";

export function LimitsCard() {
  const appContext = useApplicationContext();
  const isDesktop = useIsDesktop();
  const scheduledPostCount = appContext.context.reddit.post_stats.scheduled;
  const postLimit = appContext.subscription.limits.reddit.posts;
  const linkedAccountCount = appContext.context.reddit.accounts.length;
  const accountLimit = appContext.subscription.limits.reddit.accounts;
  const storageBytes = appContext.subscription.limits.storage_bytes;

  const [fileStats, setFileStats] = React.useState<
    FileStats | "error" | undefined
  >();

  async function loadFileStats() {
    const [success, response] = await getFileStats();
    if (success) {
      setFileStats(response.stats);
    } else {
      setFileStats("error");
    }
  }

  React.useEffect(() => {
    loadFileStats();
  }, []);

  const usedBytes =
    fileStats === "error" ? "error" : fileStats?.size ?? "loading";

  return (
    <Card>
      <Center mb="8">
        <Heading size="xs">{getMonthFormat(DateTime.utc())}</Heading>
      </Center>
      <Grid
        alignItems="center"
        gap="5"
        templateColumns={isDesktop ? "1fr 4fr" : "1fr"}
      >
        <GridItem>
          <Stack
            align="center"
            direction="row"
            fontSize="sm"
            justify={isDesktop ? "flex-start" : "space-between"}
            spacing="2"
          >
            <Text color="emphasized" fontSize="sm" fontWeight="medium">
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
          {postLimit === null ? (
            "Unlimited 😎"
          ) : (
            <Progress
              value={((scheduledPostCount ?? 0) / (postLimit ?? 1)) * 100}
            />
          )}
        </GridItem>
        <GridItem>
          <Stack
            align="center"
            direction="row"
            fontSize="sm"
            justify={isDesktop ? "flex-start" : "space-between"}
            spacing="2"
          >
            <Text
              color="emphasized"
              fontSize="sm"
              fontWeight="medium"
              whiteSpace="nowrap"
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
          {accountLimit === null ? (
            "Unlimited 😎"
          ) : (
            <Progress
              value={((linkedAccountCount ?? 0) / (accountLimit ?? 1)) * 100}
            />
          )}
        </GridItem>
        <GridItem>
          <Stack
            align="center"
            direction="row"
            fontSize="sm"
            justify={isDesktop ? "flex-start" : "space-between"}
            spacing="2"
          >
            <Text
              color="emphasized"
              fontSize="sm"
              fontWeight="medium"
              whiteSpace="nowrap"
            >
              Storage
            </Text>
            {storageBytes !== null && typeof usedBytes === "number" && (
              <Text color="muted">
                {formatBytes(usedBytes)}/{formatBytes(storageBytes)}
              </Text>
            )}
          </Stack>
        </GridItem>
        {typeof usedBytes !== "string" && (
          <GridItem>
            {storageBytes === null ? (
              "Unlimited 😎"
            ) : (
              <Progress
                value={((usedBytes ?? 0) / (storageBytes ?? 1)) * 100}
              />
            )}
          </GridItem>
        )}
        {typeof usedBytes === "string" && usedBytes === "loading" && (
          <GridItem>
            <Spinner size="xs" />
          </GridItem>
        )}
        {typeof usedBytes === "string" && usedBytes === "error" && (
          <GridItem>
            <Text color="red.300">
              Failed to load usage data. Try again later.
            </Text>
          </GridItem>
        )}
      </Grid>
    </Card>
  );
}
