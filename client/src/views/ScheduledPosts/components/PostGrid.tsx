import {
  Box,
  Divider,
  HStack,
  Icon,
  IconButton,
  Link,
  ListItem,
  Skeleton,
  Stack,
  Text,
  TextProps,
  UnorderedList,
  useBreakpointValue,
  useColorModeValue,
} from "@chakra-ui/react";
import React from "react";
import { PostRow, ScheduledPostRow } from "@/model/posts";
import { PostPreview } from "@/views/ScheduledPosts/PostPreview";
import { useDatePreferences } from "@/context/ApplicationStateContext";
import { DateTime } from "luxon";
import { useIsDesktop } from "@/hooks/desktop";
import { getFailedPostErrorData } from "@/utilities/post-string";
import { capitalize } from "@/utilities/string";
import { FaQuestionCircle } from "react-icons/fa";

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
          <DateLabel />
          <Stack spacing={3}>
            <PostGridItem
              generateEndButtons={props.generateEndButtons}
              post={undefined}
            />
            <PostGridItem
              generateEndButtons={props.generateEndButtons}
              post={undefined}
            />
            <PostGridItem
              generateEndButtons={props.generateEndButtons}
              post={undefined}
            />
          </Stack>
        </Stack>
        <Stack spacing={4}>
          <DateLabel />
          <Stack spacing={3}>
            <PostGridItem
              generateEndButtons={props.generateEndButtons}
              post={undefined}
            />
            <PostGridItem
              generateEndButtons={props.generateEndButtons}
              post={undefined}
            />
          </Stack>
        </Stack>
      </>
    ) : (
      [...postGroups].map(([date, group]) => (
        <Stack key={date} spacing={4}>
          <DateLabel>{createDateLabel(date, timezone)}</DateLabel>
          <Stack spacing={3}>
            {group.map((post) => (
              <PostGridItem
                generateEndButtons={props.generateEndButtons}
                key={post.id}
                post={post}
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
  generateEndButtons: (post: PostRow) => React.ReactNode;
}

export function PostGridItem(props: PostGridItemProps) {
  const { post, generateEndButtons } = props;
  const { timezone, use24HourTime } = useDatePreferences();
  const isDesktop = useIsDesktop();
  const spaceOutData = useBreakpointValue({ base: false, lg: true });
  const postWidth = useBreakpointValue({
    base: undefined,
    lg: "14em",
    lgplus: "16em",
    xl: "20em",
    xlplus: "22em",
  });
  const otherColumnWidth = useBreakpointValue({ base: 28, lgplus: 36, xl: 48 });
  const leftMargin = useBreakpointValue({
    base: 1,
    lgplus: 8,
    xl: 10,
    xlplus: 16,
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

  const thePost = post === undefined ? dummyPost : post;

  const timeComponent = (
    <Text
      color="muted"
      flexShrink={0}
      fontSize="sm"
      fontWeight="medium"
      whiteSpace="nowrap"
      width={isDesktop ? "20" : "10"}
    >
      {formatTime(thePost.date_scheduled)}
    </Text>
  );
  return (
    <Skeleton isLoaded={post !== undefined}>
      <Box
        bg="bg-surface"
        borderRadius="lg"
        boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
        py="3"
      >
        <HStack
          height="100%"
          justify="space-between"
          px={isDesktop ? 8 : 2}
          spacing={6}
        >
          <HStack
            flex={isDesktop ? undefined : 1}
            flexShrink={spaceOutData ? 0 : undefined}
            overflow="hidden"
            spacing={6}
          >
            {isDesktop && timeComponent}
            <Stack
              flex={1}
              overflow="hidden"
              width={isDesktop ? postWidth : undefined}
            >
              {!isDesktop && (
                <HStack justify="space-between" px="1">
                  {timeComponent}
                  {generateEndButtons(thePost)}
                </HStack>
              )}
              <PostPreview
                contents={thePost.content.body}
                nsfw={thePost.content.nsfw}
                showPreview
                title={thePost.content.title}
              >
                {!spaceOutData && (
                  <Text
                    fontSize="sm"
                    fontWeight="medium"
                    overflow="hidden"
                    pt="1"
                    textOverflow="ellipsis"
                    whiteSpace="nowrap"
                  >
                    {thePost.account} → r/{thePost.content.subreddit}
                  </Text>
                )}
              </PostPreview>
            </Stack>
            {spaceOutData && (
              <>
                <Text
                  flexShrink={0}
                  fontSize="sm"
                  fontWeight="medium"
                  width={otherColumnWidth}
                  ml={leftMargin}
                >
                  {thePost.account}
                </Text>
                <Text
                  flexShrink={0}
                  fontSize="sm"
                  fontWeight="medium"
                  width={otherColumnWidth}
                >
                  r/{thePost.content.subreddit}
                </Text>
              </>
            )}
          </HStack>
          {isDesktop && (
            <Box justifySelf="flex-end">{generateEndButtons(thePost)}</Box>
          )}
        </HStack>
        {thePost.lifecycle === "attention" && (
          <Stack spacing={2} mt="4" px={isDesktop ? 8 : 4}>
            <Divider />
            <UnorderedList color="red.500">
              {getFailedPostErrorData(thePost).map(
                ([code, errorString, helpPageUrl]) => (
                  <ListItem key={code}>
                    <HStack justify={"space-between"}>
                      <Text fontSize="sm" fontWeight="medium">
                        {errorString}
                      </Text>
                      {helpPageUrl && (
                        <IconButton
                          onClick={() => window.open(helpPageUrl, "_blank")}
                          variant={"ghost"}
                          size="sm"
                          aria-label="get help"
                          icon={<FaQuestionCircle />}
                        />
                      )}
                    </HStack>
                  </ListItem>
                ),
              )}
              {/* TODO: Add link to suspension resolution here */}
            </UnorderedList>
          </Stack>
        )}
      </Box>
    </Skeleton>
  );
}

function groupPostsByDate(posts: PostRow[], timezone: string = "local") {
  const postMap: Map<string, PostRow[]> = new Map();

  for (const post of posts) {
    const date =
      DateTime.fromISO(post.date_scheduled).setZone(timezone).toISODate() ??
      "unknown";

    if (postMap.has(date)) {
      postMap.get(date)?.push(post);
    } else {
      postMap.set(date, [post]);
    }
  }

  return postMap;
}

function createDateLabel(isoDateString: string, timezone: string = "local") {
  const userLang = navigator.language;
  const date = DateTime.fromISO(isoDateString)
    .setZone(timezone)
    .setLocale(userLang);

  const now = DateTime.now().setZone(timezone);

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
    // TODO (PD-411): When the date is tomorrow, but tomorrow is next month,
    // "Next Month" is displayed instead of tomorrow.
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
