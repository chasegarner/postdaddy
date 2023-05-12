import { Box, BoxProps, Button, Image, ImageProps } from "@chakra-ui/react";
import React from "react";
import { useApplicationContext } from "../context/UserInfoContext";

interface Props {
  src: string;
  nsfw: boolean;
  imageProps?: Omit<ImageProps, "src" | "filter" | "blur" | "objectFit">;
  boxProps?: BoxProps;
}

export function NsfwAwareImage(props: Props) {
  const settings = useApplicationContext().user.settings;

  const [show, setShow] = React.useState(!settings.censor_nsfw || !props.nsfw);

  React.useEffect(() => {
    setShow(!settings.censor_nsfw || !props.nsfw);
  }, [props.src, props.nsfw]);

  const image = (
    <Image
      {...props.imageProps}
      filter={"auto"}
      blur={show ? "none" : "15px"}
      objectFit="cover"
      src={props.src}
    />
  );

  return (
    <Box {...props.boxProps} position={"relative"}>
      {image}
      {!show && (
        <Box
          position={"absolute"}
          top={"50%"}
          left={"50%"}
          transform="translate(-50%, -50%);"
        >
          <Button
            onClick={(e) => {
              e.stopPropagation();
              setShow(true);
            }}
          >
            Show
          </Button>
        </Box>
      )}
    </Box>
  );
}
