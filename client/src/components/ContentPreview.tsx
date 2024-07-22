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
  disablePopover?: boolean;
}

const knownImageExtensions = new Set(["jpg", "jpeg", "png", "webp", "svg"]);
const knownAnimationExtensions = new Set(["gif"]);
const knownVideoExtensions = new Set(["mp4", "mov"]);

function determineContentTypeByUrl(contentUrl: string) {
  const extension = (contentUrl.split(".").pop() || "").toLowerCase();

  if (knownImageExtensions.has(extension)) {
    return ContentType.Image;
  } else if (knownAnimationExtensions.has(extension)) {
    return ContentType.Animation;
  } else if (knownVideoExtensions.has(extension)) {
    return ContentType.Video;
  }

  return ContentType.Link;
}

export function ContentPreview(props: Props) {
  const [contentType, setContentType] = React.useState<ContentType>(
    props.initialContentType,
  );

  React.useEffect(() => {
    if (props.initialContentType === ContentType.Link) {
      setContentType(determineContentTypeByUrl(props.content));
    } else {
      setContentType(props.initialContentType);
    }
  }, [props.initialContentType, props.content]);

  switch (contentType) {
    case ContentType.Link:
      return (
        <Center boxSize={10}>
          <FiLink size={30} />
        </Center>
      );
    case ContentType.BrokenMedia:
      return (
        <Center boxSize={10}>
          <FaUnlink size={30} />
        </Center>
      );
    case ContentType.Image:
      return (
        <ContentPopover
          content={<NsfwAwareImage nsfw={props.nsfw} src={props.content} />}
          trigger={
            <Box borderRadius="lg" flexShrink={0} overflow="hidden">
              <Img
                alt=""
                filter="auto"
                blur={props.nsfw ? "4px" : "none"}
                borderRadius="lg"
                cursor={props.onClick === undefined ? "auto" : "pointer"}
                h="10"
                objectFit="cover"
                onClick={props.onClick}
                onError={() => setContentType(ContentType.Link)}
                src={props.content}
                w="10"
              />
            </Box>
          }
          disabled={props.disablePopover}
        />
      );
    case ContentType.Video:
      return (
        <Flex
          align="center"
          borderColor="gray.400"
          borderRadius="lg"
          borderWidth="1px"
          boxSize="10"
          justify="center"
        >
          <Icon as={FaVideo} boxSize={5} color="gray.400" />
        </Flex>
      );
    case ContentType.Animation:
      return (
        <Flex
          align="center"
          borderColor="gray.400"
          borderRadius="lg"
          borderWidth="1px"
          boxSize="10"
          justify="center"
        >
          <Icon as={FaRegImages} boxSize={5} color="gray.400" />
        </Flex>
      );
    case ContentType.Text:
      const content = (
        <Center
          boxSize={10}
          cursor={props.onClick === undefined ? "auto" : "pointer"}
          onClick={props.onClick}
        >
          <FiFileText size={30} />
        </Center>
      );
      return props.content === "" ? (
        content
      ) : (
        <ContentPopover
          content={props.content}
          trigger={content}
          disabled={props.disablePopover}
        />
      );
  }
}

interface ContentPopoverProps {
  trigger: React.ReactNode;
  content: React.ReactNode;
  disabled?: boolean;
}

function ContentPopover(props: ContentPopoverProps) {
  if (props.disabled) {
    return props.trigger;
  }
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
