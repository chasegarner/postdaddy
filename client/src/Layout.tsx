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
import { resendVerificationEmail } from "./api/verify";
import { Banner } from "./components/Banner";
import { SitewideNotifications } from "./components/SitewideNotifications";
import { SpooferBanner } from "./components/SpooferBanner";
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
          {userInfo.state.userInfo.spoofed && <SpooferBanner />}
          <Container py="8">
            <Stack>
              {userInfo.state.userInfo.emailVerified === false && (
                <Banner
                  title="Confirm your email address"
                  status="warning"
                  description="You must confirm your email address to schedule a post."
                  allowClose={false}
                  buttonTitle={"Resend Confirmation Email"}
                  buttonOnClick={() => resendVerificationEmail(toast)}
                />
              )}
              {userInfo.state.ready === false && (
                <Center height={{ base: "50vh", lg: "90vh" }}>
                  <Spinner size={"xl"} />
                </Center>
              )}
              {userInfo.state.ready !== false && <Outlet />}
            </Stack>
          </Container>
        </Stack>
      </Flex>
    </>
  );
};

export default Layout;
