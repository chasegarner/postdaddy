import {
  Box,
  Button,
  Flex,
  Heading,
  HStack,
  Stack,
  Text,
} from "@chakra-ui/react";
import * as React from "react";
import { FaArrowLeft } from "react-icons/fa";
import { SpooferBanner } from "../components/SpooferBanner";
import { useApplicationContext } from "../context/UserInfoContext";
import { Crisp } from "crisp-sdk-web";
import { useIsDesktop } from "../hooks/desktop";

interface Props {
  title?: string;
  backButtonText: string;
  backButtonAction: () => void;
  rightButton?: JSX.Element;
  children: JSX.Element;
}

export const ProcessLayout = (props: Props) => {
  const { user } = useApplicationContext();
  const isDesktop = useIsDesktop();

  React.useEffect(() => {
    if (!user.spoofed) {
      Crisp.chat.hide();
    }
  }, []);

  return (
    <Flex
      as="section"
      direction={{ base: "column", lg: "row" }}
      height={"100vh"}
      bg="bg-canvas"
    >
      <Stack minW={0} flex="1">
        {user.spoofed && <SpooferBanner />}
        <HStack
          spacing={6}
          mt={isDesktop ? 6 : 5}
          width={"100%"}
          px={isDesktop ? 4 : 2}
          mb={6}
          justify={"space-between"}
          align={"center"}
        >
          <HStack flex={1} justifySelf={"flex-start"}>
            <Button
              leftIcon={<FaArrowLeft />}
              variant="ghost"
              onClick={() => props.backButtonAction()}
              size={isDesktop ? "md" : "sm"}
            >
              {props.backButtonText}
            </Button>
          </HStack>
          {props.title !== undefined && isDesktop && (
            <Heading size={"sm"}>{props.title}</Heading>
          )}
          {props.title !== undefined && !isDesktop && (
            <Text fontWeight={"semibold"} fontSize={"md"}>
              {props.title}
            </Text>
          )}
          <HStack flex={1} justifySelf={"flex-end"}></HStack>
          {props.rightButton !== undefined && props.rightButton}
        </HStack>
        {props.children}
      </Stack>
    </Flex>
  );
};
