import {
  Box,
  Button,
  Center,
  Flex,
  Heading,
  HStack,
  Spinner,
  Stack,
  Text,
  useBreakpointValue,
} from "@chakra-ui/react";
import * as React from "react";
import { FaArrowLeft, FaFileImport } from "react-icons/fa";
import { FiTrash2 } from "react-icons/fi";
import { Outlet } from "react-router-dom";
import { SpooferBanner } from "../components/SpooferBanner";
import { VerifyEmailBanner } from "../components/VerifyEmailBanner";
import { useUserInfo } from "../context/UserInfoContext";
import { LoadingView } from "../views/LoadingView";

interface Props {
  title: string;
  backButtonText: string;
  backButtonAction: () => void;
  children: JSX.Element;
}

export const ProcessLayout = (props: Props) => {
  const isDesktop = useBreakpointValue({ base: false, lg: true });
  const userInfo = useUserInfo();

  return (
    <Flex
      as="section"
      direction={{ base: "column", lg: "row" }}
      height={{ base: "inherit", lg: "100vh" }}
      bg="bg-canvas"
    >
      <Stack minW={0} height="100%" flex="1">
        {userInfo.state.userInfo.spoofed && <SpooferBanner />}
        <Box flex="0 1 auto">
          <Flex direction="column" align="center" px={4}>
            {userInfo.state.userInfo.emailVerified === false && (
              <VerifyEmailBanner mb="6" />
            )}
            {userInfo.state.ready === false && <LoadingView />}
            {userInfo.state.ready !== false && (
              <Stack spacing={6} mt="6" width={"100%"} mb={6}>
                <HStack justify={"space-between"}>
                  <HStack flex={1} justifySelf={"flex-start"}>
                    <Button
                      leftIcon={<FaArrowLeft />}
                      variant="ghost"
                      onClick={() => props.backButtonAction()}
                    >
                      {props.backButtonText}
                    </Button>
                  </HStack>
                  <Stack>
                    <Heading size={"sm"}>{props.title}</Heading>
                  </Stack>
                  <HStack flex={1} justifySelf={"flex-end"}></HStack>
                </HStack>
              </Stack>
            )}
          </Flex>
        </Box>
        {props.children}
      </Stack>
    </Flex>
  );
};
