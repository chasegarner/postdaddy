import { DarkMode, Stack } from "@chakra-ui/react";
import React from "react";

interface Props {
  children: React.ReactNode;
}

export function FullScreenErrorLayout(props: Props) {
  return (
    <DarkMode>
      <Stack
        spacing={"8"}
        height={"100vh"}
        backgroundColor={"blue.300"}
        align={"center"}
        justify="center"
      >
        {props.children}
      </Stack>
    </DarkMode>
  );
}
