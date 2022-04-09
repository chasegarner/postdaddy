import { Center, Spinner } from "@chakra-ui/react";
import Cookies from "js-cookie";
import * as React from "react";
import { Outlet } from "react-router-dom";
import { getLoggedIn, redirectToMainApp } from "./utils";

export const LoginLayout = () => {
  const loggedIn = getLoggedIn();

  if (loggedIn === true) {
    redirectToMainApp();
    return (
      <Center minHeight={"100vh"}>
        <Spinner size={"xl"}></Spinner>
      </Center>
    );
  }

  return <Outlet />;
};
