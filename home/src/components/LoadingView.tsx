import { Center, Spinner } from "@chakra-ui/react";
import React from "react";

export const LoadingView = () => {
  return (
    <Center minHeight={"100vh"}>
      <Spinner size={"xl"} />
    </Center>
  );
};
