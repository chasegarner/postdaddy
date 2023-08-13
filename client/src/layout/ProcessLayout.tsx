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

export function ProcessLayout(props: Props) {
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
      bg="bg-canvas"
      direction={{ base: "column", lg: "row" }}
      height="100vh"
    >
      <Stack flex="1" minW={0}>
        {user.spoofed && <SpooferBanner />}
        <HStack
          align="center"
          justify="space-between"
          mb={6}
          mt={isDesktop ? 6 : 5}
          px={isDesktop ? 4 : 2}
          spacing={6}
          width="100%"
        >
          <HStack flex={1} justifySelf="flex-start">
            <Button
              leftIcon={<FaArrowLeft />}
              onClick={() => props.backButtonAction()}
              size={isDesktop ? "md" : "sm"}
              variant="ghost"
            >
              {props.backButtonText}
            </Button>
          </HStack>
          {props.title !== undefined && isDesktop && (
            <Heading size="sm">{props.title}</Heading>
          )}
          {props.title !== undefined && !isDesktop && (
            <Text fontSize="md" fontWeight="semibold">
              {props.title}
            </Text>
          )}
          <HStack flex={1} justifySelf="flex-end" />
          {props.rightButton !== undefined && props.rightButton}
        </HStack>
        {props.children}
      </Stack>
    </Flex>
  );
}
