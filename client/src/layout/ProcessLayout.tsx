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

interface Props {}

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
      <Stack overflowY={"scroll"} flex="1">
        {userInfo.state.userInfo.spoofed && <SpooferBanner />}
        <Box>
          <Flex direction="column" align="center" px={10}>
            {userInfo.state.userInfo.emailVerified === false && (
              <VerifyEmailBanner mb="6" />
            )}
            {userInfo.state.ready === false && (
              <Center height={{ base: "50vh", lg: "90vh" }}>
                <Spinner size={"xl"} />
              </Center>
            )}
            {userInfo.state.ready !== false && (
              <Stack spacing={6} mt="6">
                <Center>
                  <Heading size={"md"}>Import CSV</Heading>
                </Center>
                <HStack justify={"space-between"}>
                  <HStack>
                    <Button leftIcon={<FaArrowLeft />} variant="ghost">
                      Finish later
                    </Button>
                  </HStack>
                  <HStack>
                    <Button colorScheme="red" leftIcon={<FiTrash2 />}>
                      Cancel Import
                    </Button>
                    <Button colorScheme={"blue"} leftIcon={<FaFileImport />}>
                      Import Posts
                    </Button>
                  </HStack>
                </HStack>
                <Outlet />
              </Stack>
            )}
          </Flex>
        </Box>
      </Stack>
    </Flex>
  );
};
