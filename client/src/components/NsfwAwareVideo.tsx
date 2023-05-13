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
    <NsfwWrapper visible={show} show={() => setShow(true)}>
      <HoverVideoPlayer
        onError={() => setHasError(true)}
        disableRemotePlayback={true}
        disablePictureInPicture={true}
        muted={true}
        preload="metadata"
        videoSrc={props.src}
        style={{ width: "100%", paddingTop: "70%" }}
        videoStyle={{ borderRadius: "var(--chakra-radii-lg)" }}
        sizingMode="container"
        pausedOverlay={
          <Flex
            backgroundColor={"blackAlpha.600"}
            width={"100%"}
            height={"100%"}
            align="center"
            justify={"center"}
            borderRadius={"var(--chakra-radii-lg)"}
          >
            <Icon boxSize={"12"} as={FaPlay} color="whiteAlpha.900" />
          </Flex>
        }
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
  } else {
    return (
      <AspectRatio ratio={10 / 7}>
        <Stack flex={1}>
          <LinkBox
            onClick={() => show()}
            bgColor={backgroundColor}
            py={20}
            textAlign={"center"}
            borderRadius={"lg"}
            width={"100%"}
          >
            <Icon color={iconColor} boxSize={8} as={FaExclamationTriangle} />
            <Text color={textColor} fontWeight={"semibold"} fontSize={"2xl"}>
              NSFW Video
            </Text>
            <LinkOverlay href="#">
              <Text color="gray.500">Click to load.</Text>
            </LinkOverlay>
          </LinkBox>
        </Stack>
      </AspectRatio>
    );
  }
}
