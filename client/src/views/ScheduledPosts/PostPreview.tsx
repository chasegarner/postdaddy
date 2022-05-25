import { Box, Img, Stack } from "@chakra-ui/react";
import * as React from "react";
import { ContentPreview, ContentType } from "../../components/ContentPreview";

interface Props {
  title: string;
  link?: string | null;
  excerpt: string | null;
  showPreview: boolean;
  accountName?: string;
  subreddit?: string;
  nsfw: boolean;
}

export const PostPreview = (props: Props) => {
  const { title, link, excerpt, showPreview, accountName, subreddit, nsfw } =
    props;
  return (
    <Stack overflow={"hidden"} direction="row" spacing="4" align="center">
      {showPreview && (
        <Box flexShrink={0} h="10" w="10">
          {link &&
            ContentPreview({
              initialContentType: ContentType.Image,
              content: link,
              nsfw,
            })}
          {!link &&
            ContentPreview({
              initialContentType: ContentType.Text,
              content: excerpt ?? "",
              nsfw,
            })}
        </Box>
      )}
      <Box>
        <Box
          fontSize="sm"
          fontWeight="medium"
          maxW={"xs"}
          overflow={"hidden"}
          textOverflow={"ellipsis"}
        >
          {title}
        </Box>
        <Box
          fontSize="sm"
          color="gray.500"
          maxW={"xs"}
          overflow={"hidden"}
          textOverflow={"ellipsis"}
        >
          {subreddit && accountName
            ? `r/${subreddit} as ${accountName}`
            : link ?? excerpt ?? "(title only)"}
        </Box>
      </Box>
    </Stack>
  );
};

function isImage(link: string) {
  return true;
  return link.endsWith(".jpg");
}
