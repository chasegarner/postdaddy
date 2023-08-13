import {
  Button,
  HStack,
  ListItem,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  OrderedList,
  Stack,
  Text,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { FaRedditAlien } from "react-icons/fa";
import { connectRedditAccount, skipRedditOnboarding } from "../../api/reddit";
import { showApiError } from "../../context/NotificationContext";

export function OnboardingModal() {
  const { isOpen, onClose, onOpen } = useDisclosure();
  const toast = useToast();

  const connectButtonRef = React.useRef(null);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    onOpen();
  }, []);

  async function addRedditAccount() {
    setLoading(true);
    const [success, response] = await connectRedditAccount();

    if (success) {
      window.location = response.redirect_uri as unknown as Location;
    } else {
      showApiError(toast, "Could not connect Reddit account.", response);
      setLoading(false);
    }
  }

  return (
    <Modal
      closeOnEsc={false}
      closeOnOverlayClick={false}
      initialFocusRef={connectButtonRef}
      isCentered
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect="none">
          <HStack align="center" justify="space-between">
            <Text>Connect to Reddit</Text>
            <Button
              onClick={async () => {
                onClose();
                await skipRedditOnboarding();
              }}
              size="sm"
              variant="ghost"
            >
              Skip
            </Button>
          </HStack>
        </ModalHeader>
        <ModalBody>
          <Stack spacing="5">
            <Text>Connect a Reddit account to start using PostDaddy!</Text>
            <OrderedList pl="6" spacing="1.5">
              <ListItem>
                <Text>
                  In a separate tab, log into the Reddit account you want to use
                  with PostDaddy.
                </Text>
              </ListItem>
              <ListItem>
                <Text>
                  Click the button below, and allow PostDaddy to use your
                  account.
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
        <ModalFooter />
      </ModalContent>
    </Modal>
  );
}
