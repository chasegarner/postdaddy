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
  return (
    <Stack spacing={3}>
      {props.posts?.map((post) => (
        <PostGridItem post={post} />
      ))}
    </Stack>
  );
}

interface PostGridItemProps {
  post: PostRow;
}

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
      {/* <HStack px="8" height={"100%"} align={"center"} justify={"space-between"}> */}
      <Grid
        px="8"
        height={"100%"}
        templateColumns={"3fr 1fr 1fr 1fr"}
        gap={"5"}
        alignItems={"center"}
      >
        <GridItem>
          <HStack spacing={10} align={"center"}>
            <Text
              whiteSpace={"nowrap"}
              fontSize={"sm"}
              fontWeight={"medium"}
              color={"muted"}
            >
              {formatTime(post.date_scheduled)}
            </Text>
            <PostPreview
              title={post.content.title}
              contents={post.content.body}
              showPreview={true}
              nsfw={post.content.nsfw}
            />
          </HStack>
        </GridItem>
        <GridItem>
          <Text fontWeight={"medium"} fontSize={"sm"}>
            {post.account}
          </Text>
        </GridItem>
        <GridItem>
          <Text fontWeight={"medium"} fontSize={"sm"}>
            r/{post.content.subreddit}
          </Text>
        </GridItem>
        <GridItem justifySelf={"end"}>
          {generateEndButtons(
            () => {},
            () => {},
            post,
            0
          )}
        </GridItem>
      </Grid>
      {/* </HStack> */}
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
