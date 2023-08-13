import React from "react";
import {
  Badge,
  Box,
  Flex,
  HStack,
  Icon,
  Image,
  Link,
  LinkBox,
  LinkOverlay,
  Stack,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import HoverVideoPlayer from "react-hover-video-player";
import {
  FaComment,
  FaExclamationTriangle,
  FaPlay,
  FaThumbsUp,
  FaUnlink,
  FaYoutube,
} from "react-icons/fa";
import { TbLetterR } from "react-icons/tb";
import { SubredditMediaData } from "../../model/insights";
import { ExternalLinkIcon } from "@chakra-ui/icons";

interface Props {
  data: SubredditMediaData;
  transformedSrc: string;
  permalinkPrefix: string;
  censorNsfw: boolean;
}

export function ContentGridItem(props: Props) {
  let content: JSX.Element;

  const [hasError, setHasError] = React.useState(false);

  if (hasError) {
    content = <BrokenLinkBox />;
  } else if (props.transformedSrc.includes("redgifs.com/")) {
    content = (
      <RedgifsEmbedWrapper>
        <ResponsiveIFrame
          orientation="portrait"
          src={props.transformedSrc}
          title={`Video for Reddit post "${props.data.title}" on RedGIFs`}
        />
      </RedgifsEmbedWrapper>
    );
    // content = <>RedGifs, skipping</>;
  } else if (props.transformedSrc.includes("youtu.be")) {
    const parts = props.transformedSrc.split("/");
    const id = parts.at(-1);
    content = (
      <YouTubeEmbedWrapper>
        <ResponsiveIFrame
          linksEnabled
          orientation="landscape"
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`}
          title={`Video for Reddit post "${props.data.title}" on YouTube`}
        />
      </YouTubeEmbedWrapper>
    );
  } else if (props.transformedSrc.includes("youtube.com/watch?")) {
    const parts = props.transformedSrc.split("v=");
    const id = parts.at(-1);
    content = (
      <YouTubeEmbedWrapper>
        <ResponsiveIFrame
          linksEnabled
          orientation="landscape"
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`}
          title={`Video for Reddit post "${props.data.title}" on YouTube`}
        />
      </YouTubeEmbedWrapper>
    );
  } else if (isVideo(props.transformedSrc)) {
    content = (
      <HoverVideoPlayer
        disablePictureInPicture
        disableRemotePlayback
        muted
        onError={() => setHasError(true)}
        pausedOverlay={
          <Flex
            align="center"
            backgroundColor="blackAlpha.600"
            height="100%"
            justify="center"
            width="100%"
          >
            <Icon as={FaPlay} boxSize="12" color="whiteAlpha.900" />
          </Flex>
        }
        preload="metadata"
        videoSrc={props.transformedSrc}
      />
    );
  } else {
    content = <Image src={props.transformedSrc} />;
  }

  return (
    <Box position="relative">
      <Stack
        backgroundColor="bg-surface"
        borderRadius="lg"
        borderWidth="1px"
        p="5"
      >
        {props.data.nsfw && (
          <NsfwWrapper filterOn={props.censorNsfw}>{content}</NsfwWrapper>
        )}
        {!props.data.nsfw && content}
        <Stack pt="1" spacing={0}>
          <Text fontWeight="semibold">{props.data.title}</Text>
          <Text color="gray.500">u/{props.data.author}</Text>
        </Stack>
        <HStack align="center" justifyContent="space-between">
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
          <HStack align="center">
            {props.data.nsfw && <Badge colorScheme="red">NSFW</Badge>}
            <Link
              href={props.permalinkPrefix + props.data.permalink}
              isExternal
            >
              <ExternalLinkIcon />
            </Link>
          </HStack>
        </HStack>
      </Stack>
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
  orientation: "portrait" | "landscape";
  linksEnabled?: boolean;
  title: string;
}

function ResponsiveIFrame(props: ResponsiveIFrameProps) {
  const defaultSandbox = `allow-scripts allow-same-origin${
    props.linksEnabled ? " allow-popups" : ""
  }`;
  return (
    <Box
      height={0}
      paddingBottom={props.orientation === "landscape" ? "56.25%" : "176.14%"}
      paddingTop="25px"
      position="relative"
    >
      <iframe
        allow="autoplay"
        frameBorder="0"
        sandbox={defaultSandbox}
        scrolling="no"
        src={props.src}
        style={{
          position: "absolute",
          top: "0",
          left: "0",
          width: "100%",
          height: "100%",
        }}
        title={props.title}
      />
    </Box>
  );
}

interface NsfwWrapperProps {
  filterOn: boolean;
  children: JSX.Element;
}

function NsfwWrapper(props: NsfwWrapperProps) {
  const [show, setShow] = React.useState(false);
  const backgroundColor = useColorModeValue("blackAlpha.800", "blackAlpha.500");
  const textColor = useColorModeValue("white", "inherit");
  const iconColor = useColorModeValue("red.600", "red.300");

  if (!props.filterOn) {
    return props.children;
  }

  if (show) {
    return props.children;
  }
  return (
    <LinkBox
      bgColor={backgroundColor}
      onClick={() => setShow(true)}
      py={20}
      textAlign="center"
    >
      <Icon as={FaExclamationTriangle} boxSize={8} color={iconColor} />
      <Text color={textColor} fontSize="2xl" fontWeight="semibold">
        Adult Content
      </Text>
      <LinkOverlay>
        <Text color="gray.500">Click to show.</Text>
      </LinkOverlay>
    </LinkBox>
  );
}

interface YouTubeEmbedWrapperProps {
  children: JSX.Element;
}

function YouTubeEmbedWrapper(props: YouTubeEmbedWrapperProps) {
  const [show, setShow] = React.useState(false);
  const backgroundColor = useColorModeValue("blackAlpha.800", "blackAlpha.500");
  const textColor = useColorModeValue("white", "inherit");

  if (show) {
    return props.children;
  }
  return (
    <LinkBox
      bgColor={backgroundColor}
      onClick={() => setShow(true)}
      py={20}
      textAlign="center"
    >
      <Icon as={FaYoutube} boxSize={16} color="red" />
      <Text color={textColor} fontSize="2xl" fontWeight="semibold">
        YouTube Content
      </Text>
      <LinkOverlay>
        <Text color="gray.500">Click to play.</Text>
      </LinkOverlay>
    </LinkBox>
  );
}

interface RedgifsEmbedWrapperProps {
  children: JSX.Element;
}

function RedgifsEmbedWrapper(props: RedgifsEmbedWrapperProps) {
  const [show, setShow] = React.useState(false);
  const backgroundColor = useColorModeValue("blackAlpha.800", "blackAlpha.500");
  const textColor = useColorModeValue("white", "inherit");

  if (show) {
    return props.children;
  }
  return (
    <LinkBox
      bgColor={backgroundColor}
      onClick={() => setShow(true)}
      py="80"
      textAlign="center"
    >
      <Icon as={TbLetterR} boxSize={8} color="red" />
      <Text color={textColor} fontSize="2xl" fontWeight="semibold">
        Redgifs Video
      </Text>
      <LinkOverlay>
        <Text color="gray.500">Click to play</Text>
      </LinkOverlay>
    </LinkBox>
  );
}

function BrokenLinkBox() {
  const backgroundColor = useColorModeValue("blackAlpha.800", "blackAlpha.500");
  const textColor = useColorModeValue("white", "inherit");

  return (
    <Box bgColor={backgroundColor} py="20" textAlign="center">
      <Icon as={FaUnlink} boxSize={8} color={textColor} />
      <Text color={textColor} fontSize="2xl" fontWeight="semibold">
        Unavailable
      </Text>
      <Text color="gray.500">Content deleted by its owner.</Text>
    </Box>
  );
}
