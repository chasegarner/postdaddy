import {
  Box,
  Grid,
  GridItem,
  HStack,
  IconButton,
  Stack,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import React from "react";
import { PostRow } from "../../../model/posts";
import { PostPreview } from "../../ScheduledPosts/PostPreview";
import { useDatePreferences } from "../../../context/UserInfoContext";
import { DateTime } from "luxon";
import { FiEdit, FiTrash2 } from "react-icons/fi";

interface Props {
  posts: PostRow[] | undefined;
}

export function PostGrid(props: Props) {
  const { timezone } = useDatePreferences();
  const postGroups = groupPostsByDate(props.posts ?? [], timezone);

  return (
    <Stack spacing={6}>
      {Array.from(postGroups).map(([date, group]) => (
        <>
          <Text fontWeight={"semibold"} fontSize={"xl"}>
            {date}
          </Text>
          {group.map((post) => (
            <PostGridItem post={post} />
          ))}
        </>
      ))}
    </Stack>
  );
}

interface PostGridItemProps {
  post: PostRow;
}
``;

export function PostGridItem(props: PostGridItemProps) {
  const { post } = props;
  const { timezone, use24HourTime } = useDatePreferences();

  function formatTime(isoDate: string) {
    const userLang = navigator.language;
    return DateTime.fromISO(isoDate)
      .setLocale(userLang)
      .setZone(timezone)
      .toLocaleString({
        hour: "numeric",
        minute: "numeric",
        hour12: !use24HourTime,
      });
  }

  return (
    <Box
      height={"20"}
      borderRadius={"lg"}
      bg="bg-surface"
      boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
    >
      {/* <Grid
        px="8"
        height={"100%"}
        templateColumns={"3fr 1fr 1fr 1fr"}
        gap={"5"}
        alignItems={"center"}
      > */}
      <HStack px="8" spacing={6} height={"100%"} justify={"space-between"}>
        <HStack spacing={10}>
          <Text
            whiteSpace={"nowrap"}
            fontSize={"sm"}
            fontWeight={"medium"}
            color={"muted"}
            width={"20"}
            flexShrink={0}
          >
            {formatTime(post.date_scheduled)}
          </Text>
          <Box
            width={"xs"}
            maxWidth={"xs"}
            flexShrink={0}
            textOverflow={"ellipsis"}
            overflow="hidden"
          >
            <PostPreview
              title={post.content.title}
              contents={post.content.body}
              showPreview={true}
              nsfw={post.content.nsfw}
            />
          </Box>
          <Text fontWeight={"medium"} fontSize={"sm"} width="36" flexShrink={0}>
            {post.account}
          </Text>
          <Text fontWeight={"medium"} fontSize={"sm"} flexShrink={0}>
            r/{post.content.subreddit}
          </Text>
        </HStack>
        <Box justifySelf={"flex-end"}>
          {generateEndButtons(
            () => {},
            () => {},
            post,
            0
          )}
        </Box>
      </HStack>
    </Box>
  );
}

export function generateEndButtons(
  onEditClick: (row: PostRow) => void,
  onDeleteClick: (row: PostRow, index: number) => void,
  data: PostRow,
  index: number
) {
  if (data.lifecycle === "completed") {
    return null;
  }
  return (
    <HStack spacing="1">
      {onEditClick && (
        <IconButton
          size={"sm"}
          icon={<FiEdit fontSize="1.25rem" />}
          variant="ghost"
          aria-label="Edit post"
          onClick={() => {
            onEditClick(data);
          }}
        />
      )}
      {onDeleteClick && (
        <IconButton
          size={"sm"}
          icon={<FiTrash2 fontSize="1.25rem" />}
          variant="ghost"
          aria-label="Delete post"
          onClick={() => {
            onDeleteClick(data, index);
          }}
        />
      )}
    </HStack>
  );
}

function groupPostsByDate(posts: PostRow[], timezone: string | undefined) {
  const postMap: Map<string, PostRow[]> = new Map();
  const defaultZone = timezone ?? "local";

  posts.forEach((post) => {
    const date =
      DateTime.fromISO(post.date_scheduled).setZone(defaultZone).toISODate() ??
      "unknown";

    if (postMap.has(date)) {
      postMap.get(date)?.push(post);
    } else {
      postMap.set(date, [post]);
    }
  });

  return postMap;
}
