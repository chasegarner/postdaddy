import { Flex, Portal, useDisclosure } from "@chakra-ui/react";
import * as React from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { Outlet } from "react-router-dom";
import { Spoofer } from "@/components/Spoofer";
import { SpooferBanner } from "@/components/SpooferBanner";
import { VerifyEmailBanner } from "@/components/VerifyEmailBanner";
import { useApplicationData } from "@/context/ApplicationStateContext";
import { Navbar } from "./Navbar";
import { Sidebar } from "./Sidebar";
import { useIsDesktop } from "@/hooks/desktop";
import { useShowCrisp } from "@/hooks/crisp";
import { TemporaryShutdownBanner } from "@/components/TemporaryShutdownBanner";

export function CondensedSidebarLayout() {
  const isDesktop = useIsDesktop();
  const { user, subscription } = useApplicationData();
  const spoofDisclosure = useDisclosure();

  useShowCrisp();

  useHotkeys("meta+shift+p", () => {
    if (user.spoofer || user.spoofed) {
      spoofDisclosure.onOpen();
    }
  });

  return (
    <>
      <Flex
        as="section"
        bg="bg-canvas"
        direction={{ base: "column", md: "row" }}
        height={isDesktop ? "100vh" : undefined}
        minHeight={isDesktop ? undefined : "100vh"}
        position="relative"
      >
        {isDesktop ? (
          <Sidebar
            isDesktop={isDesktop}
            openSpooferWindow={spoofDisclosure.onOpen}
          />
        ) : (
          <Navbar
            isDesktop={isDesktop}
            openSpooferWindow={spoofDisclosure.onOpen}
          />
        )}
        <Flex
          align="stretch"
          direction="column"
          flex="1"
          overflowY={isDesktop ? "auto" : "visible"}
        >
          {user.spoofed && <SpooferBanner />}
          <TemporaryShutdownBanner />
          {user.email_verified === false && subscription.current === null && (
            <VerifyEmailBanner mb="6" />
          )}
          <Outlet />
        </Flex>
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
}
