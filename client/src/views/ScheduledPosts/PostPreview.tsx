import {
  Box,
  HStack,
  Stack,
  StackProps,
  Text,
  TextProps,
} from "@chakra-ui/react";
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
  maxWidth?: TextProps["maxWidth"];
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
    children,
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
          {/* TODO (PD-195): If the image is NSFW, but the post isn't, NSFW blurring doesn't work */}
          {media && (
            <ContentPreview
              content={contents.info.url}
              initialContentType={typeToContentType[contents.info.file_type]}
              nsfw={nsfw}
            />
          )}
          {brokenMedia && (
            <ContentPreview
              content=""
              initialContentType={ContentType.BrokenMedia}
              nsfw={nsfw}
            />
          )}
          {contents.type === "link" && (
            // TODO (PD-192)
            <ContentPreview
              content={contents.link}
              initialContentType={ContentType.Link}
              nsfw={nsfw}
            />
          )}
          {contents.type === "text" && (
            <ContentPreview
              content={contents.text}
              initialContentType={ContentType.Text}
              nsfw={nsfw}
            />
          )}
        </Box>
      )}
      <Box overflow="hidden" textOverflow="ellipsis">
        <HStack>
          <Text
            color={titleError ? "red.500" : "inherit"}
            fontSize="sm"
            fontWeight={titleError ? "bold" : "medium"}
            maxW={props.maxWidth}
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
            maxW={props.maxWidth}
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
            maxW={props.maxWidth}
            overflow="hidden"
            textOverflow="ellipsis"
          >
            {additionalText}
          </Text>
        )}
        {children}
      </Box>
    </Stack>
  );
}
