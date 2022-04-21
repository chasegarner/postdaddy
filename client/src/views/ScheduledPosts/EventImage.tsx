import { Box, Image, Text } from "@chakra-ui/react";
import React from "react";
import { EventProps, EventWrapperProps } from "react-big-calendar";

export function EventImage(props: EventProps) {
  return (
    <Box>
      <Text>{props.event.start?.toLocaleTimeString()}</Text>
      <Image src=""></Image>
    </Box>
  );
}

export function EventWrapper(props: EventWrapperProps) {
  return <Box>{(props as any).children}</Box>;
}
