import {
  Alert,
  AlertDescription,
  Box,
  Button,
  HStack,
  Icon,
  Stack,
  StackProps,
  Text,
  useBreakpointValue,
} from "@chakra-ui/react";
import React from "react";
import { FiAlertTriangle } from "react-icons/fi";
import { useActionModal } from "./ActionDialog";

interface Props extends StackProps {}

export function TemporaryShutdownBanner(props: Props) {
  const { showModal } = useActionModal();

  const isMobile = useBreakpointValue(
    { base: true, md: false },
    { ssr: false },
  );

  const description = (
    <AlertDescription fontSize="sm">
      PostDaddy is temporarily pausing operations effective January 10th, 2025.
    </AlertDescription>
  );
  const resendButton = (
    <Button
      flexShrink={0}
      onClick={() =>
        showModal({
          title: "PostDaddy Update",
          children: (
            <Stack>
              <Text>
                We're temporarily pausing operations for PostDaddy, effective
                January 10th, 2025, to focus on making significant improvements
                to the platform.
              </Text>
              <Text>
                During this time, we'll be working on implementing major new
                features, addressing current limitations, and enhancing
                PostDaddy to better meet your social media scheduling needs.
              </Text>
              <Text fontWeight={"medium"}>
                If you need a copy of any of your uploaded files, please
                download them by the end of the day on January 10th.
              </Text>
              <Text>
                We're excited about what's ahead and will share updates with you
                as soon as we can!
              </Text>
            </Stack>
          ),
          action: (close) => close(),
          actionButtonText: "OK",
          shouldRemoveCancel: true,
        })
      }
      size="xs"
      variant="ghost"
    >
      Learn More
    </Button>
  );
  return (
    <Alert
      alignContent="center"
      borderRadius={props.rounded ? "xl" : "none"}
      flexShrink={0}
      justifyContent="space-between"
      py={4}
      status="error"
    >
      <Stack
        align={{ base: "stretch", md: "center" }}
        direction={{ base: "column", md: "row" }}
        justify="space-between"
        spacing={4}
        width="100%"
      >
        <HStack spacing={4}>
          <Icon as={FiAlertTriangle} h={6} w={6} />
          {!isMobile && description}
          {isMobile && (
            <Box display="inline">
              {description} {resendButton}
            </Box>
          )}
        </HStack>
        {!isMobile && resendButton}
      </Stack>
    </Alert>
  );
}
