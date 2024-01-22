import {
  Button,
  HStack,
  ListItem,
  Modal,
  ModalBody,
  ModalContent,
  ModalHeader,
  ModalOverlay,
  OrderedList,
  Stack,
  Text,
  useColorModeValue,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { FaRedditAlien } from "react-icons/fa";
import { connectRedditAccount, skipRedditOnboarding } from "../../api/reddit";
import { showErrorNotification } from "../../context/NotificationContext";
import { useIsDesktop } from "../../hooks/desktop";

export function OnboardingModal() {
  const { isOpen, onClose, onOpen } = useDisclosure();
  const toast = useToast();
  const isDesktop = useIsDesktop();

  const connectButtonRef = React.useRef(null);
  const [loading, setLoading] = React.useState(false);

  const subtleColor = useColorModeValue("gray.800", "gray.200");

  React.useEffect(() => {
    onOpen();
  }, []);

  async function addRedditAccount() {
    setLoading(true);
    const [success, response] = await connectRedditAccount();

    if (success) {
      window.location.href = response.redirect_uri;
    } else {
      showErrorNotification(
        toast,
        "Could not connect Reddit account.",
        response,
      );
      setLoading(false);
    }
  }

  return (
    <Modal
      closeOnEsc={false}
      closeOnOverlayClick={false}
      initialFocusRef={connectButtonRef}
      isCentered={!isDesktop}
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect="none" pb="1">
          <HStack align="center" justify="space-between">
            <Text>Connect a Reddit Account</Text>
            <Button
              onClick={async () => {
                onClose();
                await skipRedditOnboarding();
              }}
              size="md"
              variant="ghost"
            >
              Skip
            </Button>
          </HStack>
        </ModalHeader>
        <ModalBody>
          <Stack spacing="5" pb="4">
            <Text fontWeight="medium">
              To use PostDaddy, connect a Reddit account.
            </Text>
            <OrderedList pb="2" pl="4" spacing="2">
              <ListItem color={subtleColor}>
                <Text>
                  In a separate tab, log into the Reddit account you want to use
                  with PostDaddy.
                </Text>
              </ListItem>
              <ListItem color={subtleColor}>
                <Text>
                  Click the button below to authorize PostDaddy to use your
                  Reddit account.
                </Text>
              </ListItem>
            </OrderedList>
            <Button
              _hover={{ backgroundColor: "#cc3700" }}
              backgroundColor="#ff4500"
              color="white"
              iconSpacing="3"
              isLoading={loading}
              leftIcon={<FaRedditAlien />}
              loadingText="Connecting to Reddit..."
              onClick={addRedditAccount}
              ref={connectButtonRef}
            >
              Connect Reddit Account
            </Button>
          </Stack>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
