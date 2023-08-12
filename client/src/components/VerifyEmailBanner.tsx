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
  generateNotification,
  NotificationType,
  showApiError,
} from "../context/NotificationContext";
import { useApplicationContext } from "../context/UserInfoContext";

interface Props extends StackProps {}

export function VerifyEmailBanner(props: Props) {
  const toast = useToast();
  const { user } = useApplicationContext();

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
      generateNotification(
        {
          title: "Confirmation email resent",
          description:
            "Check your email for the confirmation link. (You may need to check your spam folder.)",
          type: NotificationType.Informational,
          hasClose: true,
        },
        toast,
      );
      setUsed(true);
    } else {
      showApiError(toast, "Failed to resend verification email", response);
    }
    setLoading(false);
  }

  const description = (
    <AlertDescription fontSize={"sm"}>
      Confirm{" "}
      <Text as="span" fontWeight={"semibold"}>
        {user.email}
      </Text>{" "}
      to increase your usage limits. Check your email for the confirmation link.
    </AlertDescription>
  );

  const resendButton = (
    <Tooltip label="Email was resent" isDisabled={!used}>
      <span>
        <Button
          flexShrink={0}
          onClick={resendConfirmationEmail}
          variant="ghost"
          size={"xs"}
          isDisabled={used}
          isLoading={loading}
        >
          Resend Confirmation Email
        </Button>
      </span>
    </Tooltip>
  );

  return (
    <Alert
      status={"warning"}
      borderRadius={props.rounded ? "xl" : "none"}
      justifyContent={"space-between"}
      alignContent="center"
      py={4}
    >
      <Stack
        width={"100%"}
        spacing={4}
        direction={{ base: "column", md: "row" }}
        align={{ base: "stretch", md: "center" }}
        justify={"space-between"}
      >
        <HStack spacing={4}>
          <Icon w={6} h={6} as={FiInfo} />
          {!isMobile && description}
          {isMobile && (
            <Box display={"inline"}>
              {description} {resendButton}
            </Box>
          )}
        </HStack>
        {!isMobile && resendButton}
      </Stack>
    </Alert>
  );
}
