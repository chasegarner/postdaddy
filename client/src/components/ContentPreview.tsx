import {
  Center,
  Img,
  Popover,
  PopoverArrow,
  PopoverBody,
  PopoverContent,
  PopoverTrigger,
} from "@chakra-ui/react";
import React from "react";
import { FaUnlink } from "react-icons/fa";
import { FiFileText, FiLink } from "react-icons/fi";
import { NsfwAwareImage } from "./NsfwAwareImage";

export enum ContentType {
  Image,
  Video,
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
  // If is a link, try to generate a preview, display tooltip with larger version
  // If is text, generate a tooltip with a preview
  // If is a link with no preview, display the link icon

  // TODO (Launch): This should respect the "censor_nsfw" setting

  const [contentType, setContentType] = React.useState<ContentType>(
    props.initialContentType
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
            <Img
              objectFit="cover"
              w="10"
              h="10"
              src={props.content}
              alt=""
              onError={() => setContentType(ContentType.Link)}
              cursor={props.onClick !== undefined ? "pointer" : "auto"}
              onClick={props.onClick}
            />
          }
          content={<NsfwAwareImage src={props.content} nsfw={props.nsfw} />}
        />
      );
    case ContentType.Video:
      return (
        <ContentPopover
          trigger={
            <Img
              objectFit="cover"
              w="10"
              h="10"
              src={props.content}
              alt=""
              onError={() => setContentType(ContentType.Link)}
              cursor={props.onClick !== undefined ? "pointer" : "auto"}
              onClick={props.onClick}
            />
          }
          content={<NsfwAwareImage src={props.content} nsfw={props.nsfw} />}
        />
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
