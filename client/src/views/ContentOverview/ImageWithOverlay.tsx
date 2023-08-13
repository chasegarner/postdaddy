import {
  Box,
  BoxProps,
  Button,
  Heading,
  Image,
  LightMode,
  Skeleton,
  Stack,
  Text,
} from "@chakra-ui/react";
import * as React from "react";

type ImageWithOverlayProps = BoxProps & {
  title: string;
  url?: string;
  alt?: string;
  src: string;
  spacing?: string;
};

export function ImageWithOverlay(props: ImageWithOverlayProps) {
  const {
    title,
    url,
    src,
    alt,
    spacing = "8",
    objectPosition = "cover",
    ...rest
  } = props;

  return (
    <Box
      borderRadius="xl"
      height="xs"
      overflow="hidden"
      position="relative"
      width="md"
      {...rest}
    >
      <Image
        alt={alt}
        fallback={<Skeleton />}
        objectFit="cover"
        objectPosition={objectPosition}
        src={src}
      />
      {/* <Box
        position="absolute"
        inset="0"
        bgGradient="linear(to-t, blackAlpha.300 20%, blackAlpha.700)"
        px={{ base: '6', md: '10' }}
        py={{ base: '6', md: '10' }}
      >
        <Stack spacing={spacing}>
          <Stack spacing="4">
            <Heading size="lg" color="white">
              {title}
            </Heading>
          </Stack>
        </Stack>
      </Box> */}
    </Box>
  );
}
