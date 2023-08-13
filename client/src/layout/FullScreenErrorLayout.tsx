import { DarkMode, Stack } from "@chakra-ui/react";
import React from "react";

interface Props {
  children: React.ReactNode;
}

export function FullScreenErrorLayout(props: Props) {
  return (
    <DarkMode>
      <Stack
        align="center"
        backgroundColor="blue.300"
        height="100vh"
        justify="center"
        spacing="8"
      >
        {props.children}
      </Stack>
    </DarkMode>
  );
}
