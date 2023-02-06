import {
  Box,
  Center,
  Flex,
  Portal,
  Spinner,
  Stack,
  useBreakpointValue,
  useDisclosure,
} from "@chakra-ui/react";
import * as React from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { Outlet } from "react-router-dom";
import { Spoofer } from "../components/Spoofer";
import { SpooferBanner } from "../components/SpooferBanner";
import { VerifyEmailBanner } from "../components/VerifyEmailBanner";
import {
  isApplicationReady,
  useApplicationContext,
} from "../context/UserInfoContext";
import { Navbar } from "./Navbar";
import { Sidebar } from "./Sidebar";

interface Props {
  setLoggedIn: (newValue: boolean) => void;
}

export const CondensedSidebarLayout = (props: Props) => {
  const isDesktop =
    useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? true;
  const { user } = useApplicationContext();
  const appReady = isApplicationReady();
  const spoofDisclosure = useDisclosure();

  if (user.spoofer) {
    useHotkeys("meta+shift+p", () => spoofDisclosure.onOpen());
  }

  return (
    <>
      <Flex
        as="section"
        direction={{ base: "column", md: "row" }}
        height="100vh"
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
          {user.spoofed && <SpooferBanner />}
          <Flex direction={"column"} flex="1">
            <Stack flex="1">
              <Flex flex="1" direction="column" align="stretch">
                {user.email_verified === false && <VerifyEmailBanner mb="6" />}
                {!appReady && (
                  <Center height={{ base: "50vh", lg: "90vh" }}>
                    <Spinner size={"xl"} />
                  </Center>
                )}
                {appReady && <Outlet />}
              </Flex>
            </Stack>
          </Flex>
        </Stack>
      </Flex>
      {user.spoofer && (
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
