import {
  Box,
  HStack,
  Skeleton,
  Stack,
  Text,
  TextProps,
  useBreakpointValue,
  useColorModeValue,
} from "@chakra-ui/react";
import React from "react";
import { PostRow, ScheduledPostRow } from "../../../model/posts";
import { PostPreview } from "../PostPreview";
import { useDatePreferences } from "../../../context/UserInfoContext";
import { DateTime } from "luxon";
import { capitalize } from "../../../utils";
import { useIsDesktop } from "../../../hooks/desktop";

interface Props {
  posts: PostRow[] | undefined;
  generateEndButtons: (post: PostRow) => React.ReactNode;
  noContentView?: React.ReactElement;
}

export function PostGrid(props: Props) {
  const { timezone } = useDatePreferences();
  const postGroups = groupPostsByDate(props.posts ?? [], timezone);

  if (props.posts?.length === 0 && props.noContentView) {
    return props.noContentView;
  }

  const innerContent =
    props.posts === undefined ? (
      <>
        <Stack spacing={4}>
          <DateLabel children={undefined} />
          <Stack spacing={3}>
            <PostGridItem
              post={undefined}
              generateEndButtons={props.generateEndButtons}
            />
            <PostGridItem
              post={undefined}
              generateEndButtons={props.generateEndButtons}
            />
            <PostGridItem
              post={undefined}
              generateEndButtons={props.generateEndButtons}
            />
          </Stack>
        </Stack>
        <Stack spacing={4}>
          <DateLabel children={undefined} />
          <Stack spacing={3}>
            <PostGridItem
              post={undefined}
              generateEndButtons={props.generateEndButtons}
            />
            <PostGridItem
              post={undefined}
              generateEndButtons={props.generateEndButtons}
            />
          </Stack>
        </Stack>
      </>
    ) : (
      Array.from(postGroups).map(([date, group]) => (
        <Stack key={date} spacing={4}>
          <DateLabel>{createDateLabel(date, timezone)}</DateLabel>
          <Stack spacing={3}>
            {group.map((post) => (
              <PostGridItem
                key={post.id}
                post={post}
                generateEndButtons={props.generateEndButtons}
              />
            ))}
          </Stack>
        </Stack>
      ))
    );

  return (
    <Stack py={10} spacing={10}>
      {innerContent}
    </Stack>
  );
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
  generateEndButtons: (post: PostRow) => React.ReactNode;
}

export function PostGridItem(props: PostGridItemProps) {
  const { post, generateEndButtons } = props;
  const { timezone, use24HourTime } = useDatePreferences();
  const isDesktop = useIsDesktop();
  const spaceOutData = useBreakpointValue({ base: false, lg: true });
  const postWidth = useBreakpointValue({
    base: undefined,
    lg: "18em",
    xl: "22em",
  });
  const otherColumnWidth = useBreakpointValue({ base: 28, xl: 48, "2xl": 56 });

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

  const thePost = post === undefined ? dummyPost : post;

  const timeComponent = (
    <Text
      whiteSpace={"nowrap"}
      fontSize={"sm"}
      fontWeight={"medium"}
      color={"muted"}
      width={isDesktop ? "20" : "10"}
      flexShrink={0}
    >
      {formatTime(thePost.date_scheduled)}
    </Text>
  );

  return (
    <Skeleton isLoaded={post !== undefined}>
      <Box
        py="3"
        borderRadius={"lg"}
        bg="bg-surface"
        boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
      >
        <HStack
          px={isDesktop ? 8 : 2}
          spacing={6}
          height={"100%"}
          justify={"space-between"}
        >
          <HStack
            spacing={6}
            overflow={"hidden"}
            flexShrink={isDesktop ? 0 : undefined}
            flex={isDesktop ? undefined : 1}
          >
            {isDesktop && timeComponent}
            <Stack
              width={isDesktop ? postWidth : undefined}
              maxW={isDesktop ? postWidth : undefined}
              overflow={"hidden"}
              flex={1}
            >
              {!isDesktop && (
                <HStack px="1" justify={"space-between"}>
                  {timeComponent}
                  {generateEndButtons(thePost)}
                </HStack>
              )}
              <PostPreview
                title={thePost.content.title}
                contents={thePost.content.body}
                showPreview={true}
                nsfw={thePost.content.nsfw}
                children={
                  !spaceOutData && (
                    <Text
                      pt="1"
                      fontWeight={"medium"}
                      fontSize={"sm"}
                      whiteSpace={"nowrap"}
                      overflow={"hidden"}
                      textOverflow={"ellipsis"}
                    >
                      {thePost.account} → r/{thePost.content.subreddit}
                    </Text>
                  )
                }
              />
            </Stack>
            {spaceOutData && (
              <>
                <Text
                  fontWeight={"medium"}
                  fontSize={"sm"}
                  width={otherColumnWidth}
                  flexShrink={0}
                >
                  {thePost.account}
                </Text>
                <Text
                  fontWeight={"medium"}
                  fontSize={"sm"}
                  width={otherColumnWidth}
                  flexShrink={0}
                >
                  r/{thePost.content.subreddit}
                </Text>
              </>
            )}
          </HStack>
          {isDesktop && (
            <Box justifySelf={"flex-end"}>{generateEndButtons(thePost)}</Box>
          )}
        </HStack>
        {thePost.lifecycle === "attention" && (
          <HStack px={isDesktop ? 8 : 2} mt="4">
            <Text fontSize={"sm"} fontWeight={"medium"} color={"muted"}>
              <Text
                as="span"
                fontSize={"sm"}
                fontWeight={"bold"}
                color={"muted"}
              >
                Error:{" "}
              </Text>
              {thePost.failure_reason}
            </Text>
          </HStack>
        )}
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

const dummyPost: ScheduledPostRow = {
  lifecycle: "scheduled",
  status: "scheduled",
  id: "",
  date_created: "...",
  date_scheduled: "",
  date_updated: "",
  deletion_options: null,
  account: "...",
  content: {
    title: "...",
    subreddit: "...",
    flair: null,
    comments: [],
    original_content: false,
    send_replies_to_inbox: false,
    spoilers: false,
    nsfw: false,
    body: {
      type: "text",
      text: "...",
    },
  },
};
