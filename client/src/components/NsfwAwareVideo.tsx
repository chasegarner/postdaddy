import {
  AspectRatio,
  Box,
  BoxProps,
  Button,
  Flex,
  Icon,
  Image,
  ImageProps,
  LinkBox,
  LinkOverlay,
  Stack,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import React from "react";
import { useApplicationContext } from "../context/UserInfoContext";
import HoverVideoPlayer from "react-hover-video-player";
import { FaExclamationTriangle, FaPlay } from "react-icons/fa";

interface Props {
  src: string;
  nsfw: boolean;
  boxProps?: BoxProps;
}

export function NsfwAwareVideo(props: Props) {
  const settings = useApplicationContext().user.settings;

  const [show, setShow] = React.useState(!settings.censor_nsfw || !props.nsfw);
  const [hasError, setHasError] = React.useState(false);

  React.useEffect(() => {
    setShow(!settings.censor_nsfw || !props.nsfw);
  }, [props.src, props.nsfw]);

  return (
    <NsfwWrapper show={() => setShow(true)} visible={show}>
      <HoverVideoPlayer
        disablePictureInPicture
        disableRemotePlayback
        muted
        onError={() => setHasError(true)}
        pausedOverlay={
          <Flex
            align="center"
            backgroundColor="blackAlpha.600"
            borderRadius="var(--chakra-radii-lg)"
            height="100%"
            justify="center"
            width="100%"
          >
            <Icon as={FaPlay} boxSize="12" color="whiteAlpha.900" />
          </Flex>
        }
        preload="metadata"
        sizingMode="container"
        style={{ width: "100%", paddingTop: "70%" }}
        videoSrc={props.src}
        videoStyle={{ borderRadius: "var(--chakra-radii-lg)" }}
      />
    </NsfwWrapper>
  );
}

interface NsfwWrapperProps {
  visible: boolean;
  show: () => void;
  children: React.ReactElement;
}

function NsfwWrapper(props: NsfwWrapperProps) {
  const { visible, show, children } = props;
  const backgroundColor = useColorModeValue("blackAlpha.800", "blackAlpha.500");
  const textColor = useColorModeValue("white", "inherit");
  const iconColor = useColorModeValue("red.600", "red.300");

  if (visible) {
    return children;
  }
  return (
    <AspectRatio ratio={10 / 7}>
      <Stack flex={1}>
        <LinkBox
          bgColor={backgroundColor}
          borderRadius="lg"
          onClick={() => show()}
          py={20}
          textAlign="center"
          width="100%"
        >
          <Icon as={FaExclamationTriangle} boxSize={8} color={iconColor} />
          <Text color={textColor} fontSize="2xl" fontWeight="semibold">
            NSFW Video
          </Text>
          <LinkOverlay>
            <Text color="gray.500">Click to load.</Text>
          </LinkOverlay>
        </LinkBox>
      </Stack>
    </AspectRatio>
  );
}
