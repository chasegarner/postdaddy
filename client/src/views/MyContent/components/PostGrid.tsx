import {
  Box,
  HStack,
  IconButton,
  Skeleton,
  Stack,
  Text,
  TextProps,
  useBreakpointValue,
  useColorModeValue,
} from "@chakra-ui/react";
import React from "react";
import { PostRow } from "../../../model/posts";
import { PostPreview } from "../../ScheduledPosts/PostPreview";
import {
  useApplicationContext,
  useDatePreferences,
} from "../../../context/UserInfoContext";
import { DateTime } from "luxon";
import { FiEdit, FiExternalLink, FiTrash2 } from "react-icons/fi";
import { capitalize } from "../../../utils";
import { CompletedPostMenu } from "../../ScheduledPosts/components/CompletedPostMenu";

interface Props {
  posts: PostRow[] | undefined;
  onEditClick: (row: PostRow) => void;
  onDeleteClick: (row: PostRow) => void;
}

export function PostGrid(props: Props) {
  const { timezone } = useDatePreferences();
  const postGroups = groupPostsByDate(props.posts ?? [], timezone);

  const innerContent =
    props.posts === undefined ? (
      <>
        <Stack spacing={4}>
          <DateLabel children={undefined} />
          <Stack spacing={3}>
            <PostGridItem
              post={undefined}
              onEditClick={props.onEditClick}
              onDeleteClick={props.onDeleteClick}
            />
            <PostGridItem
              post={undefined}
              onEditClick={props.onEditClick}
              onDeleteClick={props.onDeleteClick}
            />
            <PostGridItem
              post={undefined}
              onEditClick={props.onEditClick}
              onDeleteClick={props.onDeleteClick}
            />
          </Stack>
        </Stack>
        <Stack spacing={4}>
          <DateLabel children={undefined} />
          <Stack spacing={3}>
            <PostGridItem
              post={undefined}
              onEditClick={props.onEditClick}
              onDeleteClick={props.onDeleteClick}
            />
            <PostGridItem
              post={undefined}
              onEditClick={props.onEditClick}
              onDeleteClick={props.onDeleteClick}
            />
          </Stack>
        </Stack>
      </>
    ) : (
      Array.from(postGroups).map(([date, group]) => (
        <Stack spacing={4}>
          <DateLabel>{createDateLabel(date, timezone)}</DateLabel>
          <Stack spacing={3}>
            {group.map((post) => (
              <PostGridItem
                post={post}
                onEditClick={props.onEditClick}
                onDeleteClick={props.onDeleteClick}
              />
            ))}
          </Stack>
        </Stack>
      ))
    );

  return <Stack spacing={10}>{innerContent}</Stack>;
}

function DateLabel(props: TextProps) {
  const isSkeleton = props.children === undefined;
  const defaultProps: TextProps = {
    fontWeight: "semibold",
    fontSize: "xl",
  };

  if (isSkeleton) {
    return (
      <Skeleton>
        <Text {...defaultProps}>...</Text>
      </Skeleton>
    );
  }

  return <Text {...defaultProps} {...props} />;
}

interface PostGridItemProps {
  post: PostRow | undefined;
  onEditClick: (post: PostRow) => void;
  onDeleteClick: (post: PostRow) => void;
}

export function PostGridItem(props: PostGridItemProps) {
  const { post, onEditClick, onDeleteClick } = props;
  const { timezone, use24HourTime } = useDatePreferences();
  const appContext = useApplicationContext();
  const useOldReddit = appContext.user.settings.link_to_old_reddit;
  const spaceOutData = useBreakpointValue({ base: false, lg: true });
  const postWidth = useBreakpointValue({
    base: "14em",
    lg: "18em",
    xl: "32em",
  });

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

  const innerContent =
    post !== undefined ? (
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
            width={postWidth}
            maxWidth={postWidth}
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
          {spaceOutData && (
            <>
              <Text
                fontWeight={"medium"}
                fontSize={"sm"}
                width="28"
                flexShrink={0}
              >
                {post.account}
              </Text>
              <Text
                fontWeight={"medium"}
                fontSize={"sm"}
                width="28"
                flexShrink={0}
              >
                r/{post.content.subreddit}
              </Text>
            </>
          )}
          {!spaceOutData && (
            <Stack spacing={1}>
              <Text
                fontWeight={"medium"}
                fontSize={"sm"}
                width="28"
                flexShrink={0}
              >
                {post.account} →
              </Text>
              <Text
                fontWeight={"medium"}
                fontSize={"sm"}
                width="28"
                flexShrink={0}
              >
                r/{post.content.subreddit}
              </Text>
            </Stack>
          )}
        </HStack>
        <Box justifySelf={"flex-end"}>
          {post.lifecycle !== "completed" && (
            <HStack spacing="1">
              <IconButton
                icon={<FiEdit />}
                variant="ghost"
                aria-label="Edit post"
                onClick={() => {
                  onEditClick(post);
                }}
                size={"sm"}
                fontSize={"1.25rem"}
              />
              <IconButton
                icon={<FiTrash2 />}
                variant="ghost"
                aria-label="Delete post"
                onClick={() => {
                  onDeleteClick(post);
                }}
                size={"sm"}
                fontSize={"1.25rem"}
              />
            </HStack>
          )}
          {post.lifecycle === "completed" && (
            <HStack spacing={1}>
              <IconButton
                // isDisabled={row.status.startsWith("deleted")}
                variant={"ghost"}
                aria-label="view on Reddit"
                icon={<FiExternalLink />}
                onClick={() =>
                  post.link &&
                  window.open(
                    (useOldReddit
                      ? "https://old.reddit.com"
                      : "https://reddit.com") + post.link,
                    "_blank"
                  )
                }
                size={"sm"}
                fontSize={"1.25rem"}
              />
              <CompletedPostMenu post={post} updatePost={() => {}} />
            </HStack>
          )}
        </Box>
      </HStack>
    ) : null;

  return (
    <Skeleton isLoaded={post !== undefined}>
      <Box
        py="3"
        borderRadius={"lg"}
        bg="bg-surface"
        boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
      >
        {innerContent}
      </Box>
    </Skeleton>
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

function createDateLabel(isoDateString: string, timezone: string | undefined) {
  const defaultZone = timezone ?? "local";
  const userLang = navigator.language;
  const date = DateTime.fromISO(isoDateString)
    .setZone(defaultZone)
    .setLocale(userLang);

  const now = DateTime.now().setZone(defaultZone);

  const isThisYear = date.year !== now.year;
  const isToday = date.hasSame(now, "day");
  const isTomorrow =
    date.startOf("day").diff(now.startOf("day"), "days").days === 1;

  const shortDate = date.toLocaleString({
    weekday: "long",
    year: isThisYear ? "numeric" : undefined,
    day: "numeric",
    month: "long",
  });

  const weekDayName = date.toFormat("EEEE");

  if (isToday || isTomorrow) {
    const relativeDate = date.toRelativeCalendar() ?? "";
    return `${
      isCapitalized(weekDayName) ? capitalize(relativeDate) : relativeDate
    } (${shortDate})`;
  }

  return shortDate;
}

function isCapitalized(value: string) {
  return value.length > 0 && value.charAt(0) === value.charAt(0).toUpperCase();
}
