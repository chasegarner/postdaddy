import {
  Box,
  Center,
  Flex,
  Icon,
  Img,
  Popover,
  PopoverArrow,
  PopoverBody,
  PopoverContent,
  PopoverTrigger,
} from "@chakra-ui/react";
import React from "react";
import { FaRegImages, FaUnlink, FaVideo } from "react-icons/fa";
import { FiFileText, FiLink } from "react-icons/fi";
import { NsfwAwareImage } from "./NsfwAwareImage";

export enum ContentType {
  Image,
  Video,
  Animation,
  Text,
  Link,
  BrokenMedia,
}

interface Props {
  initialContentType: ContentType;
  content: string;
  nsfw: boolean;
  onClick?: () => void;
}

export function ContentPreview(props: Props) {
  const [contentType, setContentType] = React.useState<ContentType>(
    props.initialContentType,
  );

  switch (contentType) {
    case ContentType.Link:
      return (
        <Center boxSize={10}>
          <FiLink size={30}></FiLink>
        </Center>
      );
    case ContentType.BrokenMedia:
      return (
        <Center boxSize={10}>
          <FaUnlink size={30}></FaUnlink>
        </Center>
      );
    case ContentType.Image:
      return (
        <ContentPopover
          trigger={
            <Box overflow={"hidden"} borderRadius={"lg"} flexShrink={0}>
              <Img
                objectFit="cover"
                w="10"
                h="10"
                src={props.content}
                alt=""
                onError={() => setContentType(ContentType.Link)}
                cursor={props.onClick !== undefined ? "pointer" : "auto"}
                onClick={props.onClick}
                borderRadius={"lg"}
                filter={"auto"}
                blur={props.nsfw ? "4px" : "none"}
              />
            </Box>
          }
          content={<NsfwAwareImage src={props.content} nsfw={props.nsfw} />}
        />
      );
    case ContentType.Video:
      return (
        <Flex
          borderWidth="1px"
          borderColor={"gray.400"}
          borderRadius={"lg"}
          align={"center"}
          justify={"center"}
          boxSize={"10"}
        >
          <Icon color="gray.400" boxSize={5} as={FaVideo} />
        </Flex>
      );
    case ContentType.Animation:
      return (
        <Flex
          borderWidth="1px"
          borderColor={"gray.400"}
          borderRadius={"lg"}
          align={"center"}
          justify={"center"}
          boxSize={"10"}
        >
          <Icon color="gray.400" boxSize={5} as={FaRegImages} />
        </Flex>
      );
    case ContentType.Text:
      const content = (
        <Center
          cursor={props.onClick !== undefined ? "pointer" : "auto"}
          boxSize={10}
          onClick={props.onClick}
        >
          <FiFileText size={30}></FiFileText>
        </Center>
      );
      return props.content === "" ? (
        content
      ) : (
        <ContentPopover trigger={content} content={props.content} />
      );
  }
}

interface ContentPopoverProps {
  trigger: React.ReactNode;
  content: React.ReactNode;
}

function ContentPopover(props: ContentPopoverProps) {
  return (
    <Popover trigger="hover">
      <PopoverTrigger>{props.trigger}</PopoverTrigger>
      <PopoverContent style={{ whiteSpace: "normal" }}>
        <PopoverArrow />
        <PopoverBody>{props.content}</PopoverBody>
      </PopoverContent>
    </Popover>
  );
}

export const typeToContentType: Record<
  "image" | "video" | "animation",
  ContentType
> = {
  animation: ContentType.Animation,
  video: ContentType.Video,
  image: ContentType.Image,
};
