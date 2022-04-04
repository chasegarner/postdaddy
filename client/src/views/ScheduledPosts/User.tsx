import { Box, Img, Stack } from "@chakra-ui/react";
import * as React from "react";
import { ContentPreview, ContentType } from "../../components/ContentPreview";

interface UserProps {
  title: string;
  link?: string | null;
  excerpt?: string | null;
}

export const User = (props: UserProps) => {
  const { title, link, excerpt } = props;
  return (
    <Stack overflow={"hidden"} direction="row" spacing="4" align="center">
      <Box flexShrink={0} h="10" w="10">
        {link &&
          ContentPreview({
            initialContentType: ContentType.Image,
            content: link,
          })}
        {excerpt &&
          ContentPreview({
            initialContentType: ContentType.Text,
            content: excerpt,
          })}
      </Box>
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
          {link ?? excerpt ?? ""}
        </Box>
      </Box>
    </Stack>
  );
};

function isImage(link: string) {
  return true;
  return link.endsWith(".jpg");
}
