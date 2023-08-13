import { Box, HStack, Img, Stack, StackProps, Text } from "@chakra-ui/react";
import * as React from "react";
import {
  ContentPreview,
  ContentType,
  typeToContentType,
} from "../../components/ContentPreview";
import { HelpCircle } from "../../components/HelpCircle";
import { PostBodyContentsUiLayer } from "../../model/posts";

interface Props {
  title: string;
  contents: PostBodyContentsUiLayer;
  showPreview: boolean;
  accountName?: string;
  subreddit?: string;
  nsfw: boolean;
  titleError?: string;
  contentError?: string;
  additionalText?: string;
  stackProps?: StackProps;
  children?: React.ReactNode;
}

export function PostPreview(props: Props) {
  const {
    title,
    contents,
    showPreview,
    accountName,
    subreddit,
    nsfw,
    titleError,
    contentError,
    additionalText,
    stackProps,
  } = props;
  const media = contents.type === "media" && contents.info !== null;
  const brokenMedia = contents.type === "media" && contents.info === null;
  const link = contents.type === "link" ? contents.link : undefined;
  const excerpt = contents.type === "text" ? contents.text : undefined;

  return (
    <Stack
      align="center"
      direction="row"
      overflow="hidden"
      spacing="4"
      {...stackProps}
    >
      {showPreview && (
        <Box flexShrink={0} h="10" w="10">
          {media &&
            ContentPreview({
              initialContentType: typeToContentType[contents.info.file_type],
              content: contents.info.url,
              // If the image is NSFW, but the post isn't, NSFW blurring doesn't work
              nsfw,
            })}
          {brokenMedia &&
            ContentPreview({
              initialContentType: ContentType.BrokenMedia,
              content: "",
              nsfw,
            })}
          {contents.type === "link" &&
            ContentPreview({
              initialContentType: ContentType.Image,
              content: contents.link,
              nsfw,
            })}
          {contents.type === "text" &&
            ContentPreview({
              initialContentType: ContentType.Text,
              content: contents.text,
              nsfw,
            })}
        </Box>
      )}
      <Box overflow="hidden" textOverflow="ellipsis">
        <HStack>
          <Text
            color={titleError ? "red.500" : "inherit"}
            fontSize="sm"
            fontWeight={titleError ? "bold" : "medium"}
            maxW="xs"
            overflow="hidden"
            textOverflow="ellipsis"
            whiteSpace="nowrap"
          >
            {title}
          </Text>
          {titleError && <HelpCircle helpContent={titleError} />}
        </HStack>
        <HStack>
          <Text
            color={contentError ? "red.500" : "gray.500"}
            fontSize="sm"
            fontWeight={contentError ? "medium" : "normal"}
            maxW="xs"
            overflow="hidden"
            textOverflow="ellipsis"
            whiteSpace="nowrap"
          >
            {subreddit && accountName
              ? `${accountName} → r/${subreddit}`
              : link ??
                (excerpt === "" || excerpt === undefined
                  ? "(title only)"
                  : excerpt)}
          </Text>
          {contentError && <HelpCircle helpContent={contentError} />}
        </HStack>
        {additionalText && (
          <Text
            color={contentError ? "red.500" : "gray.500"}
            fontSize="sm"
            fontWeight={contentError ? "medium" : "normal"}
            maxW="xs"
            overflow="hidden"
            textOverflow="ellipsis"
          >
            {additionalText}
          </Text>
        )}
        {props.children}
      </Box>
    </Stack>
  );
}
