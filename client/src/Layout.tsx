import {
  Box,
  Center,
  Container,
  Flex,
  Portal,
  Spinner,
  Stack,
  useBreakpointValue,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import * as React from "react";
import { Outlet } from "react-router-dom";
import { Spoofer } from "./components/Spoofer";
import { SpooferBanner } from "./components/SpooferBanner";
import { VerifyEmailBanner } from "./components/VerifyEmailBanner";
import { useUserInfo } from "./context/UserInfoContext";
import { useKeyPress } from "./hooks/keys";
import { Navbar } from "./layout/Navbar";
import { Sidebar } from "./layout/Sidebar";

interface Props {
  setLoggedIn: (newValue: boolean) => void;
}

export const Layout = (props: Props) => {
  const isDesktop = useBreakpointValue({ base: false, lg: true });
  const userInfo = useUserInfo();
  const toast = useToast();
  const spoofDisclosure = useDisclosure();

  useKeyPress(
    {
      key: "P",
      modifier: "ctrl",
    },
    () => userInfo.state.userInfo.spoofer && spoofDisclosure.onOpen()
  );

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
          <Sidebar
            setLoggedIn={props.setLoggedIn}
            openSpooferWindow={spoofDisclosure.onOpen}
          />
        ) : (
          <Navbar
            setLoggedIn={props.setLoggedIn}
            openSpooferWindow={spoofDisclosure.onOpen}
          />
        )}
        <Stack overflowY={"scroll"} flex="1">
          {userInfo.state.userInfo.spoofed && <SpooferBanner />}
          <Box>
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
          </Box>
        </Stack>
      </Flex>
      {userInfo.state.userInfo.spoofer && (
        <Portal>
          <Spoofer
            isOpen={spoofDisclosure.isOpen}
            onClose={spoofDisclosure.onClose}
          />
        </Portal>
      )}
    </>
  );
};

export default Layout;
