import {
  Flex,
  Portal,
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
import { useApplicationContext } from "../context/UserInfoContext";
import { Navbar } from "./Navbar";
import { Sidebar } from "./Sidebar";
import { Crisp } from "crisp-sdk-web";
import { useIsDesktop } from "../hooks/desktop";

export const CondensedSidebarLayout = () => {
  const isDesktop = useIsDesktop();
  const { user, subscription } = useApplicationContext();
  const spoofDisclosure = useDisclosure();

  React.useEffect(() => {
    if (!user.spoofed) {
      Crisp.chat.show();
    }
  }, []);

  if (user.spoofer || user.spoofed) {
    useHotkeys("meta+shift+p", () => spoofDisclosure.onOpen());
  }

  return (
    <>
      <Flex
        as="section"
        direction={{ base: "column", md: "row" }}
        height={"100vh"}
        bg="bg-canvas"
        position={"relative"}
      >
        {isDesktop ? (
          <Sidebar
            openSpooferWindow={spoofDisclosure.onOpen}
            isDesktop={isDesktop}
          />
        ) : (
          <Navbar
            openSpooferWindow={spoofDisclosure.onOpen}
            isDesktop={isDesktop}
          />
        )}
        <Stack overflowY={"scroll"} flex="1">
          {user.spoofed && <SpooferBanner />}
          <Flex direction={"column"} flex="1">
            <Stack flex="1">
              <Flex flex="1" direction="column" align="stretch">
                {user.email_verified === false &&
                  subscription.current === null && <VerifyEmailBanner mb="6" />}
                <Outlet />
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
