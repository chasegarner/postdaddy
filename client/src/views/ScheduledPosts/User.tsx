import { Box, Img, Stack } from "@chakra-ui/react";
import * as React from "react";
import { BsFileEarmark } from "react-icons/bs";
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
        {/* {link && isImage(link) ? (
          <Img
            objectFit="cover"
            htmlWidth="160px"
            htmlHeight="160px"
            w="10"
            h="10"
            src={link}
            alt=""
            onError={(self) => self.currentTarget.src = ""}
          />
        ) : (
          <BsFileEarmark size={"30px"} />
        )} */}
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
