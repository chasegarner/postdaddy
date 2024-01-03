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

type ActionButton = {
  title: string;
  onClick: () => void;
  shouldClose?: boolean;
};

interface Props {
  title: string;
  content: string | React.ReactNode;
  icon: {
    icon: IconType;
    backgroundColor: BackgroundProps["bg"];
    color: IconProps["color"];
  };
  hasClose?: boolean;
  onClose: () => void;
  id?: ToastId;
  primaryButton?: ActionButton;
  secondaryButton?: ActionButton;
}

export function Notification(props: Props) {
  const buttons = (
    <ButtonGroup size="sm" spacing="3">
      {props.primaryButton && (
        <Button
          flex={1}
          onClick={() => {
            props.primaryButton?.onClick();
            if (props.primaryButton?.shouldClose !== false) {
              props.onClose();
            }
          }}
        >
          {props.primaryButton.title}
        </Button>
      )}
      {props.secondaryButton && (
        <Button
          flex={1}
          onClick={() => {
            props.secondaryButton?.onClick();
            if (props.secondaryButton?.shouldClose !== false) {
              props.onClose();
            }
          }}
        >
          {props.secondaryButton.title}
        </Button>
      )}
    </ButtonGroup>
  );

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
              {buttons}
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
