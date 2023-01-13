import {
  Box,
  Center,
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
import { Spoofer } from "../components/Spoofer";
import { SpooferBanner } from "../components/SpooferBanner";
import { VerifyEmailBanner } from "../components/VerifyEmailBanner";
import { useUserInfo } from "../context/UserInfoContext";
import { useKeyPress } from "../hooks/keys";
import { Navbar } from "./Navbar";
import { Sidebar } from "./Sidebar";

interface Props {
  setLoggedIn: (newValue: boolean) => void;
}

export const CondensedSidebarLayout = (props: Props) => {
  const isDesktop =
    useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? true;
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
      <Flex
        as="section"
        direction={{ base: "column", md: "row" }}
        height={{ base: "inherit", md: "100vh" }}
        bg="bg-canvas"
      >
        {isDesktop ? (
          <Sidebar
            setLoggedIn={props.setLoggedIn}
            openSpooferWindow={spoofDisclosure.onOpen}
            isDesktop={isDesktop}
          />
        ) : (
          <Navbar
            setLoggedIn={props.setLoggedIn}
            openSpooferWindow={spoofDisclosure.onOpen}
            isDesktop={isDesktop}
          />
        )}
        <Stack overflowY={"scroll"} flex="1">
          {userInfo.state.userInfo.spoofed && <SpooferBanner />}
          <Box>
            <Stack>
              <Flex direction="column" align="stretch">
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
            </Stack>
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
