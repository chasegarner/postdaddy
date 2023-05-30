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
        <ResponsiveIFrame orientation="portrait" src={props.transformedSrc} />
      </RedgifsEmbedWrapper>
    );
    // content = <>RedGifs, skipping</>;
  } else if (props.transformedSrc.includes("youtu.be")) {
    const parts = props.transformedSrc.split("/");
    const id = parts[parts.length - 1];
    content = (
      <YouTubeEmbedWrapper>
        <ResponsiveIFrame
          orientation="landscape"
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`}
        />
      </YouTubeEmbedWrapper>
    );
  } else if (props.transformedSrc.includes("youtube.com/watch?")) {
    const parts = props.transformedSrc.split("v=");
    const id = parts[parts.length - 1];
    content = (
      <YouTubeEmbedWrapper>
        <ResponsiveIFrame
          orientation="landscape"
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`}
        />
      </YouTubeEmbedWrapper>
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
        {props.data.nsfw && (
          <NsfwWrapper filterOn={props.censorNsfw}>{content}</NsfwWrapper>
        )}
        {!props.data.nsfw && content}
        <Stack spacing={0} pt="1">
          <Text fontWeight="semibold">{props.data.title}</Text>
          <Text color={"gray.500"}>u/{props.data.author}</Text>
        </Stack>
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
  orientation: "portrait" | "landscape";
}

function ResponsiveIFrame(props: ResponsiveIFrameProps) {
  return (
    <Box
      position={"relative"}
      paddingBottom={props.orientation === "landscape" ? "56.25%" : "176.14%"}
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
        allow="autoplay"
        frameBorder={"0"}
        scrolling="no"
      ></iframe>
    </Box>
  );
}

interface NsfwWrapperProps {
  filterOn: boolean;
  children: JSX.Element;
}

function NsfwWrapper(props: NsfwWrapperProps) {
  if (!props.filterOn) {
    return props.children;
  }

  const [show, setShow] = React.useState(false);
  const backgroundColor = useColorModeValue("blackAlpha.800", "blackAlpha.500");
  const textColor = useColorModeValue("white", "inherit");
  const iconColor = useColorModeValue("red.600", "red.300");

  if (show) {
    return props.children;
  } else {
    return (
      <LinkBox
        onClick={() => setShow(true)}
        bgColor={backgroundColor}
        py={20}
        textAlign={"center"}
      >
        <Icon color={iconColor} boxSize={8} as={FaExclamationTriangle} />
        <Text color={textColor} fontWeight={"semibold"} fontSize={"2xl"}>
          Adult Content
        </Text>
        <LinkOverlay href="#">
          <Text color="gray.500">Click to show.</Text>
        </LinkOverlay>
      </LinkBox>
    );
  }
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
  } else {
    return (
      <LinkBox
        onClick={() => setShow(true)}
        bgColor={backgroundColor}
        py={20}
        textAlign={"center"}
      >
        <Icon color={"red"} boxSize={16} as={FaYoutube} />
        <Text color={textColor} fontWeight={"semibold"} fontSize={"2xl"}>
          YouTube Content
        </Text>
        <LinkOverlay href="#">
          <Text color="gray.500">Click to play.</Text>
        </LinkOverlay>
      </LinkBox>
    );
  }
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
  } else {
    return (
      <LinkBox
        onClick={() => setShow(true)}
        bgColor={backgroundColor}
        py={"80"}
        textAlign={"center"}
      >
        <Icon color={"red"} boxSize={8} as={TbLetterR} />
        <Text color={textColor} fontWeight={"semibold"} fontSize={"2xl"}>
          Redgifs Video
        </Text>
        <LinkOverlay href="#">
          <Text color="gray.500">Click to play</Text>
        </LinkOverlay>
      </LinkBox>
    );
  }
}

function BrokenLinkBox() {
  const backgroundColor = useColorModeValue("blackAlpha.800", "blackAlpha.500");
  const textColor = useColorModeValue("white", "inherit");

  return (
    <Box bgColor={backgroundColor} py={"20"} textAlign={"center"}>
      <Icon color={textColor} boxSize={8} as={FaUnlink} />
      <Text color={textColor} fontWeight={"semibold"} fontSize={"2xl"}>
        Unavailable
      </Text>
      <Text color="gray.500">Content deleted by its owner.</Text>
    </Box>
  );
}
