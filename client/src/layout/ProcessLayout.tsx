import { Box, Button, Flex, Heading, HStack, Stack } from "@chakra-ui/react";
import * as React from "react";
import { FaArrowLeft } from "react-icons/fa";
import { SpooferBanner } from "../components/SpooferBanner";
import { useApplicationContext } from "../context/UserInfoContext";
import { Crisp } from "crisp-sdk-web";

interface Props {
  title?: string;
  backButtonText: string;
  backButtonAction: () => void;
  rightButton?: JSX.Element;
  children: JSX.Element;
}

export const ProcessLayout = (props: Props) => {
  const { user } = useApplicationContext();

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
      <Stack minW={0} height="100%" flex="1">
        {user.spoofed && <SpooferBanner />}
        <Box flex="0 1 auto">
          <Flex direction="column" align="center" px={4}>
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
                {props.title !== undefined && (
                  <Stack>
                    <Heading size={"sm"}>{props.title}</Heading>
                  </Stack>
                )}
                <HStack flex={1} justifySelf={"flex-end"}></HStack>
                {props.rightButton !== undefined && props.rightButton}
              </HStack>
            </Stack>
          </Flex>
        </Box>
        {props.children}
      </Stack>
    </Flex>
  );
};
