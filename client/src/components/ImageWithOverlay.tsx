import React from "react";
import {
  Box,
  ButtonGroup,
  Flex,
  Icon,
  IconButton,
  Image,
  ImageProps,
} from "@chakra-ui/react";
import HoverVideoPlayer from "react-hover-video-player";
import { FaPlay } from "react-icons/fa";

interface Props extends ImageProps {
  nsfw: boolean;
}

export function ImageWithOverlay(props: Props) {
  const isImage = !isVideo(props.src!);
  return (
    <Box position={"relative"}>
      {/* {props.nsfw && <Flex position={"absolute"} backgroundColor={"blue.900"} zIndex={100} width={"100%"} height={"100%"}></Flex>} */}
      {isImage && <Image {...props} />}
      {!isImage && (
        <HoverVideoPlayer
          crossOrigin={undefined}
          disableRemotePlayback={true}
          disablePictureInPicture={true}
          muted={true}
          preload="metadata"
          videoSrc={props.src!}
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
      )}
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
