import {
  Center,
  Container,
  Flex,
  Spinner,
  Stack,
  useBreakpointValue,
  useToast,
} from "@chakra-ui/react";
import * as React from "react";
import { Outlet } from "react-router-dom";
import { SpooferBanner } from "./components/SpooferBanner";
import { VerifyEmailBanner } from "./components/VerifyEmailBanner";
import { useUserInfo } from "./context/UserInfoContext";
import { Navbar } from "./layout/Navbar";
import { Sidebar } from "./layout/Sidebar";

interface Props {
  setLoggedIn: (newValue: boolean) => void;
}

export const Layout = (props: Props) => {
  const isDesktop = useBreakpointValue({ base: false, lg: true });
  const userInfo = useUserInfo();
  const toast = useToast();
  return (
    <>
      {/* <SitewideNotifications/> */}
      <Flex
        as="section"
        direction={{ base: "column", lg: "row" }}
        height={{ base: "inherit", lg: "100vh" }}
        bg="bg-canvas"
      >
        {isDesktop ? (
          <Sidebar setLoggedIn={props.setLoggedIn} />
        ) : (
          <Navbar setLoggedIn={props.setLoggedIn} />
        )}
        <Stack overflowY={"scroll"} flex="1">
          {userInfo.state.userInfo.spoofed && <SpooferBanner py="8" />}
          <Container maxW={"8xl"} py="8">
            <Flex direction="column" align="stretch" px={10} pb={2}>
              {userInfo.state.userInfo.emailVerified === false && (
                <VerifyEmailBanner mb="6" />
              )}
              {userInfo.state.ready === false && (
                <Center height={{ base: "50vh", lg: "90vh" }}>
                  <Spinner size={"xl"} />
                </Center>
              )}
              {userInfo.state.ready !== false && <Outlet />}
            </Flex>
          </Container>
        </Stack>
      </Flex>
    </>
  );
};

export default Layout;
