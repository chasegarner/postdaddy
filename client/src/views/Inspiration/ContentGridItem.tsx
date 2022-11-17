import React from "react";
import {
  Badge,
  Box,
  Flex,
  HStack,
  Icon,
  Image,
  Link,
  Stack,
  Text,
} from "@chakra-ui/react";
import HoverVideoPlayer from "react-hover-video-player";
import { FaComment, FaPlay, FaThumbsUp } from "react-icons/fa";
import { SubredditMediaData } from "../../model/insights";
import { ExternalLinkIcon } from "@chakra-ui/icons";

interface Props {
  data: SubredditMediaData;
  transformedSrc: string;
  permalinkPrefix: string;
}

export function ContentGridItem(props: Props) {
  let content: JSX.Element;

  const [hasError, setHasError] = React.useState(false);

  if (hasError) {
    content = <>Error</>;
  } else if (props.transformedSrc.includes("redgifs.com/")) {
    // content = <Box position="relative" paddingBottom={"177.48%"}><iframe src={props.src} frameBorder='0' scrolling='no' width='100%' height='100%' style={{
    //   position: "absolute",
    //   top: 0,
    //   left: 0
    // }} allowFullScreen></iframe></Box>
    content = <>RedGifs, skipping</>;
  } else if (props.transformedSrc.includes("youtu.be")) {
    const parts = props.transformedSrc.split("/");
    const id = parts[parts.length - 1];
    content = (
      <ResponsiveIFrame src={`https://www.youtube-nocookie.com/embed/${id}`} />
    );
  } else if (props.transformedSrc.includes("youtube.com/watch?")) {
    const parts = props.transformedSrc.split("v=");
    const id = parts[parts.length - 1];
    content = (
      <ResponsiveIFrame src={`https://www.youtube-nocookie.com/embed/${id}`} />
    );
  } else if (isVideo(props.transformedSrc)) {
    content = (
      <HoverVideoPlayer
        onError={() => setHasError(true)}
        disableRemotePlayback={true}
        disablePictureInPicture={true}
        muted={true}
        preload="metadata"
        videoSrc={props.transformedSrc}
        pausedOverlay={
          <Flex
            backgroundColor={"blackAlpha.600"}
            width={"100%"}
            height={"100%"}
            align="center"
            justify={"center"}
          >
            <Icon boxSize={"12"} as={FaPlay} color="whiteAlpha.900" />
          </Flex>
        }
      />
    );
  } else {
    content = <Image src={props.transformedSrc} />;
  }

  return (
    <Box position={"relative"}>
      {/* {props.nsfw && <Flex position={"absolute"} backgroundColor={"blue.900"} zIndex={100} width={"100%"} height={"100%"}></Flex>} */}
      <Stack
        backgroundColor={"bg-surface"}
        borderRadius={"lg"}
        borderWidth="1px"
        p="5"
      >
        {content}

        <Text pt="1" fontWeight="semibold">
          {props.data.title}
        </Text>
        <HStack align={"center"} justifyContent={"space-between"}>
          <HStack spacing={3}>
            <HStack>
              <Icon as={FaThumbsUp} />
              <Text>{props.data.score.toLocaleString()}</Text>
            </HStack>
            <HStack>
              <Icon as={FaComment} />
              <Text>{props.data.comment_count.toLocaleString()}</Text>
            </HStack>
          </HStack>
          <HStack align={"center"}>
            {props.data.nsfw && <Badge colorScheme={"red"}>NSFW</Badge>}
            <Link
              href={props.permalinkPrefix + props.data.permalink}
              isExternal
            >
              <ExternalLinkIcon />
            </Link>
          </HStack>
        </HStack>
      </Stack>
      {/* <ButtonGroup py={4} px={3} borderBottomRadius={"xl"} width={"100%"} backgroundColor="blackAlpha.800" position={"absolute"} bottom="3" left={"0px"} zIndex={10}>
    <IconButton aria-label="download"></IconButton>
    </ButtonGroup> */}
    </Box>
  );
}

function isVideo(src: string) {
  return (
    src.endsWith(".mp4") || src.includes(".mp4?") || src.includes("format=mp4")
  );
}

interface ResponsiveIFrameProps {
  src: string;
}

function ResponsiveIFrame(props: ResponsiveIFrameProps) {
  return (
    <Box
      position={"relative"}
      paddingBottom="56.25%"
      paddingTop={"25px"}
      height={0}
    >
      <iframe
        style={{
          position: "absolute",
          top: "0",
          left: "0",
          width: "100%",
          height: "100%",
        }}
        src={props.src}
      ></iframe>
    </Box>
  );
}
