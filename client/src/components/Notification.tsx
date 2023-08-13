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

export function Notification(props: Props) {
  return (
    <Box as="section" pb={{ base: "2", md: "4" }} px={{ base: "4", md: "8" }}>
      <Flex direction="row-reverse">
        <Flex
          bg="bg-surface"
          borderRadius="lg"
          boxShadow={useColorModeValue("md", "md-dark")}
          direction={{ base: "column", sm: "row" }}
          overflow="hidden"
          width={{ base: "full", sm: "md" }}
        >
          <Center
            bg={props.icon.backgroundColor}
            display={{ base: "none", sm: "flex" }}
            px="5"
          >
            <Icon as={props.icon.icon} boxSize="10" color={props.icon.color} />
          </Center>
          <Stack direction="row" flex="1" p="4" spacing="3">
            <Stack flex="1" spacing="2.5">
              <Stack spacing="1">
                <Text fontSize="sm" fontWeight="medium">
                  {props.title}
                </Text>
                <Text color="muted" fontSize="sm">
                  {props.content}
                </Text>
              </Stack>
              <ButtonGroup size="sm" spacing="3" variant="link">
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
}
