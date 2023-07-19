import { Badge, HStack, Stack, Text } from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { SubredditAttributes } from "../../../api/subreddits";
import { Card } from "../../../components/Card";
import { NsfwAwareImage } from "../../../components/NsfwAwareImage";
import { useIsDesktop } from "../../../hooks/desktop";

interface Props {
  attributes: SubredditAttributes;
}

export function BasicSubredditInfoCard(props: Props) {
  const { attributes } = props;
  const isDesktop = useIsDesktop();

  return (
    <Card>
      <Stack
        direction={isDesktop ? "row" : "column"}
        spacing={6}
        align={"center"}
      >
        <NsfwAwareImage
          src={attributes.icon_url}
          nsfw={attributes.nsfw}
          imageProps={{
            boxSize: "100px",
            borderRadius: "full",
          }}
          boxProps={{
            boxSize: "100px",
            flexShrink: 0,
          }}
        />
        <Stack>
          <HStack>
            <Text fontWeight={"semibold"} fontSize="lg">
              {attributes.title}
            </Text>
            {attributes.nsfw && <Badge colorScheme={"red"}>NSFW</Badge>}
          </HStack>
          <Text wordBreak={"break-word"}>{attributes.description}</Text>
          <Stack spacing={0}>
            <HStack spacing={2}>
              <Text fontWeight={"medium"}>Subscribers:</Text>
              <Text>{attributes.subscriber_count.toLocaleString()}</Text>
            </HStack>
            <HStack spacing={2}>
              <Text fontWeight={"medium"}>Created on:</Text>
              <Text>{formatDate(attributes.created_date)}</Text>
            </HStack>
          </Stack>
        </Stack>
      </Stack>
    </Card>
  );
}

function formatDate(isoDate: string) {
  const userLang = navigator.language;
  return DateTime.fromISO(isoDate)
    .setLocale(userLang)
    .toLocaleString(DateTime.DATE_FULL);
}
