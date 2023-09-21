import {
  Box,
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
import { makeVeryShortFormatDate } from "../utilities/date";
import { Card } from "./Card";
import { useIsDesktop } from "../hooks/desktop";
import { formatBytes } from "../utilities/string";

export function UsageCard() {
  const appContext = useApplicationContext();
  const isDesktop = useIsDesktop();
  const scheduledPostCount = appContext.context.reddit.post_stats.scheduled;
  const postLimit = appContext.subscription.limits.reddit.posts;
  const linkedAccountCount = appContext.context.reddit.accounts.length;
  const accountLimit = appContext.subscription.limits.reddit.accounts;
  const storageBytes = appContext.subscription.limits.storage_bytes;
  const startPeriod = makeVeryShortFormatDate(
    appContext.subscription.usage_period.start,
    appContext.user.settings.timezone ?? undefined,
    true,
  );
  const endPeriod = makeVeryShortFormatDate(
    appContext.subscription.usage_period.end,
    appContext.user.settings.timezone ?? undefined,
    true,
  );
  const resetAt = formatLimitsResetDate(
    appContext.subscription.usage_period.end,
    appContext.user.settings.timezone ?? undefined,
    appContext.user.settings.use_24_hour_time,
  );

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
    <>
      <Card>
        <Stack spacing={6}>
          <Box>
            <Center mb="8">
              <Stack align={"center"} spacing={1}>
                <Heading textAlign={"center"} size="xs">
                  Usage for {startPeriod} - {endPeriod}
                </Heading>
                <Text fontSize={"sm"} color={"muted"}>
                  Will reset on {resetAt}.
                </Text>
              </Stack>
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
            </Grid>
          </Box>
        </Stack>
      </Card>
      <Card>
        <Stack>
          <Box>
            <Center mb="8">
              <Stack align={"center"}>
                <Heading size="xs">Account Limits</Heading>
              </Stack>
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
                  <Text
                    color="emphasized"
                    fontSize="sm"
                    fontWeight="medium"
                    whiteSpace="nowrap"
                  >
                    Linked Reddit Accounts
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
                    value={
                      ((linkedAccountCount ?? 0) / (accountLimit ?? 1)) * 100
                    }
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
          </Box>
        </Stack>
      </Card>
    </>
  );
}

export function formatLimitsResetDate(
  date: string,
  timezone: string | undefined,
  use24HourTime: boolean,
) {
  return DateTime.fromISO(date)
    .setLocale(navigator.language)
    .setZone(timezone)
    .toLocaleString({
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      hour12: !use24HourTime,
      timeZoneName: "shortGeneric",
    });
}
