import { Box, Button, Image } from "@chakra-ui/react";
import React from "react";
import { useApplicationContext } from "../context/UserInfoContext";

interface Props {
  url: string;
  nsfw: boolean;
}

export function NsfwAwareImage(props: Props) {
  const settings = useApplicationContext().user.settings;

  const [show, setShow] = React.useState(!settings.censor_nsfw || !props.nsfw);

  const image = (
    <Image
      filter={"auto"}
      blur={show ? "none" : "15px"}
      objectFit="cover"
      src={props.url}
    />
  );

  return (
    <Box position={"relative"}>
      {image}
      {!show && (
        <Box
          position={"absolute"}
          top={"50%"}
          left={"50%"}
          transform="translate(-50%, -50%);"
        >
          <Button onClick={() => setShow(true)}>Show</Button>
        </Box>
      )}
    </Box>
  );
}
