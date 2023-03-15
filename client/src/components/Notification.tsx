import { IconProps } from "@chakra-ui/icons";
import {
  BackgroundProps,
  Box,
  Button,
  ButtonGroup,
  Center,
  CloseButton,
  Flex,
  Icon,
  Stack,
  Text,
  ToastId,
  useColorModeValue,
} from "@chakra-ui/react";
import * as React from "react";
import { IconType } from "react-icons/lib";

interface Props {
  title: string;
  content: string | React.ReactNode;
  icon: {
    icon: IconType;
    backgroundColor: BackgroundProps["bg"];
    color: IconProps["color"];
  };
  primaryButton?: typeof Button;
  secondaryButton?: typeof Button;
  hasClose?: boolean;
  onClose?: () => void;
  id?: ToastId;
}

export const Notification = (props: Props) => {
  return (
    <Box as="section" pb={{ base: "2", md: "4" }} px={{ base: "4", md: "8" }}>
      <Flex direction="row-reverse">
        <Flex
          direction={{ base: "column", sm: "row" }}
          width={{ base: "full", sm: "md" }}
          boxShadow={useColorModeValue("md", "md-dark")}
          bg="bg-surface"
          borderRadius="lg"
          overflow="hidden"
        >
          <Center
            display={{ base: "none", sm: "flex" }}
            bg={props.icon.backgroundColor}
            px="5"
          >
            <Icon as={props.icon.icon} boxSize="10" color={props.icon.color} />
          </Center>
          <Stack direction="row" p="4" spacing="3" flex="1">
            <Stack spacing="2.5" flex="1">
              <Stack spacing="1">
                <Text fontSize="sm" fontWeight="medium">
                  {props.title}
                </Text>
                <Text fontSize="sm" color="muted">
                  {props.content}
                </Text>
              </Stack>
              <ButtonGroup variant="link" size="sm" spacing="3">
                <>
                  {props.primaryButton}
                  {props.secondaryButton}
                </>
              </ButtonGroup>
            </Stack>
            {props.hasClose && (
              <CloseButton
                onClick={props.onClose}
                transform="translateY(-6px)"
              />
            )}
          </Stack>
        </Flex>
      </Flex>
    </Box>
  );
};
