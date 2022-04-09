import { Box, Circle, Img, VisuallyHidden } from "@chakra-ui/react";
import React from "react";
import { FaPlay } from "react-icons/fa";

export function DemoVideo() {
  return (
    <Box
      className="group"
      cursor="pointer"
      position="relative"
      rounded="lg"
      overflow="hidden"
    >
      <Img
        alt="Screenshot of Envelope App"
        src="https://res.cloudinary.com/chakra-ui-pro/image/upload/v1621085270/pro-website/app-screenshot-light_kit2sp.png"
      />
      <Circle
        size="20"
        as="button"
        bg="white"
        shadow="lg"
        color="blue.600"
        position="absolute"
        top="50%"
        left="50%"
        transform="translate3d(-50%, -50%, 0)"
        fontSize="xl"
        transition="all 0.2s"
        _groupHover={{
          transform: "translate3d(-50%, -50%, 0) scale(1.05)",
        }}
      >
        <VisuallyHidden>Play demo video</VisuallyHidden>
        <FaPlay />
      </Circle>
    </Box>
  );
}
