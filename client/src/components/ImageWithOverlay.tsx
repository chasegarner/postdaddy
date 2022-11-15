import React from "react";
import { Box, Flex, Icon, Image, ImageProps } from "@chakra-ui/react";
import HoverVideoPlayer from "react-hover-video-player";
import { FaPlay } from "react-icons/fa";

interface Props extends ImageProps {
  src: string;
  nsfw: boolean;
  imageProps?: Omit<ImageProps, "src">;
}

export function ImageWithOverlay(props: Props) {
  let content: JSX.Element;

  if (props.src.startsWith("https://redgifs.com/")) {
    // content = <Box position="relative" paddingBottom={"177.48%"}><iframe src={props.src} frameBorder='0' scrolling='no' width='100%' height='100%' style={{
    //   position: "absolute",
    //   top: 0,
    //   left: 0
    // }} allowFullScreen></iframe></Box>
    content = <>RedGifs, skipping</>;
  } else if (props.src.startsWith("https://youtu.be")) {
    const parts = props.src.split("/");
    const id = parts[parts.length - 1];
    content = (
      <ResponsiveIFrame src={`https://www.youtube-nocookie.com/embed/${id}`} />
    );
  } else if (props.src.startsWith("https://www.youtube.com/watch?")) {
    const parts = props.src.split("v=");
    const id = parts[parts.length - 1];
    content = (
      <ResponsiveIFrame src={`https://www.youtube-nocookie.com/embed/${id}`} />
    );
  } else if (isVideo(props.src)) {
    content = (
      <HoverVideoPlayer
        disableRemotePlayback={true}
        disablePictureInPicture={true}
        muted={true}
        preload="metadata"
        videoSrc={props.src}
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
    content = <Image src={props.src} {...props.imageProps} />;
  }

  return (
    <Box position={"relative"}>
      {/* {props.nsfw && <Flex position={"absolute"} backgroundColor={"blue.900"} zIndex={100} width={"100%"} height={"100%"}></Flex>} */}
      {content}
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
