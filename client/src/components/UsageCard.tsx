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
import { useUserInfo } from "../context/UserInfoContext";
import { getMonthFormat } from "../utilities/date";
import { Card } from "./Card";

export function LimitsCard() {
  const userInfo = useUserInfo();
  const userInfoLoaded =
    userInfo.state.currentPlan.limits !== undefined &&
    userInfo.state.currentPlan.redditAccounts !== undefined;
  const scheduledPostCount =
    userInfo.state.currentPlan.limits?.monthlyPostStats.scheduled;
  const postLimit = userInfo.state.currentPlan.limits?.monthlyPostStats.limit;
  const linkedAccountCount = userInfo.state.currentPlan.redditAccounts?.length;
  const accountLimit =
    userInfo.state.currentPlan.limits?.redditAccountConnectionLimit;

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
            {userInfoLoaded && postLimit !== null && (
              <Text color="muted">
                {scheduledPostCount}/{postLimit}
              </Text>
            )}
          </Stack>
        </GridItem>
        <GridItem>
          {userInfoLoaded &&
            (postLimit !== null ? (
              <Progress
                value={((scheduledPostCount ?? 0) / (postLimit ?? 1)) * 100}
              />
            ) : (
              "Unlimited 😎"
            ))}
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
            {userInfoLoaded && accountLimit !== null && (
              <Text color="muted">
                {linkedAccountCount}/{accountLimit}
              </Text>
            )}
          </Stack>
        </GridItem>
        <GridItem>
          {userInfoLoaded &&
            (accountLimit !== null ? (
              <Progress
                value={((linkedAccountCount ?? 0) / (accountLimit ?? 1)) * 100}
              />
            ) : (
              "Unlimited 😎"
            ))}
        </GridItem>
      </Grid>
    </Card>
  );
}
