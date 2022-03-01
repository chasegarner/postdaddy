import { Center, Spinner } from "@chakra-ui/react";
import Cookies from "js-cookie";
import * as React from "react";
import { Outlet } from "react-router-dom";
import request from "superagent";
import { storeCredentialsIfLocalhost } from "./utils";

export const LoginLayout = () => {
  const [loggedIn, setLoggedIn] = React.useState<boolean | undefined>(
    undefined
  );

  React.useEffect(() => {
    checkIfLoggedIn(setLoggedIn);
  }, []);

  if (loggedIn === undefined || loggedIn == true) {
    return (
      <Center minHeight={"100vh"}>
        <Spinner size={"xl"}></Spinner>
      </Center>
    );
  }

  return <Outlet />;
};

async function checkIfLoggedIn(changeState: (state: boolean) => void) {
  try {
    const result = await request
      .post("https://auth.of-tools-beta.xyz/v1/refresh-token")
      .withCredentials();
    if (result.statusCode == 200) {
      storeCredentialsIfLocalhost(result);
    }
  } catch (e) {
    changeState(false);
  }
}
