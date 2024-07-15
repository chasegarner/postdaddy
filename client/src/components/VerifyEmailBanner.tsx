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
  Tooltip,
  useBreakpointValue,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { FiInfo } from "react-icons/fi";
import { resendVerificationEmail } from "../api/verify";
import {
  showNotification,
  NotificationType,
  showErrorNotification,
} from "../context/NotificationContext";
import { useApplicationData } from "../context/ApplicationStateContext";

interface Props extends StackProps {}

export function VerifyEmailBanner(props: Props) {
  const toast = useToast();
  const { user } = useApplicationData();

  const [loading, setLoading] = React.useState(false);
  const [used, setUsed] = React.useState(false);

  const isMobile = useBreakpointValue(
    { base: true, md: false },
    { ssr: false },
  );

  async function resendConfirmationEmail() {
    setLoading(true);
    const [success, response] = await resendVerificationEmail();
    if (success) {
      showNotification(
        {
          title: "Confirmation email resent",
          description:
            "Check your email for the confirmation link. (If you can't find it, check your spam folder.)",
          type: NotificationType.Informational,
          hasClose: true,
        },
        toast,
      );
      setUsed(true);
    } else {
      showErrorNotification(
        toast,
        "Failed to resend verification email",
        response,
      );
    }
    setLoading(false);
  }

  const description = (
    <AlertDescription fontSize="sm">
      Verify{" "}
      <Text as="span" fontWeight="semibold">
        {user.email}
      </Text>{" "}
      to schedule up to 5 free posts per month! Check your email for the
      confirmation link.
    </AlertDescription>
  );
  const resendButton = (
    <Tooltip isDisabled={!used} label="Email was resent">
      <span>
        <Button
          flexShrink={0}
          isDisabled={used}
          isLoading={loading}
          onClick={resendConfirmationEmail}
          size="xs"
          variant="ghost"
        >
          Resend Confirmation Email
        </Button>
      </span>
    </Tooltip>
  );
  return (
    <Alert
      alignContent="center"
      borderRadius={props.rounded ? "xl" : "none"}
      flexShrink={0}
      justifyContent="space-between"
      py={4}
      status="info"
    >
      <Stack
        align={{ base: "stretch", md: "center" }}
        direction={{ base: "column", md: "row" }}
        justify="space-between"
        spacing={4}
        width="100%"
      >
        <HStack spacing={4}>
          <Icon as={FiInfo} h={6} w={6} />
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
