import { Box, Center, Spinner } from "@chakra-ui/react";
import * as React from "react";
import { Outlet } from "react-router-dom";
import request from "superagent";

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
      window.location.replace("https://app.of-tools-beta.xyz");
    }
  } catch (e) {
    changeState(false);
  }
}
