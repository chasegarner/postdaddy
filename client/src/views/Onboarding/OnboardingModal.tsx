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
      size="lg"
      isOpen={isOpen}
      onClose={onClose}
      closeOnEsc={false}
      closeOnOverlayClick={false}
      isCentered={true}
      initialFocusRef={connectButtonRef}
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect={"none"}>
          <HStack justify={"space-between"} align="center">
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
          <Stack spacing={"5"}>
            <Text>Connect a Reddit account to start using PostDaddy!</Text>
            <OrderedList spacing={"1.5"} pl="6">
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
              ref={connectButtonRef}
              _hover={{ backgroundColor: "#cc3700" }}
              iconSpacing={"3"}
              color="white"
              backgroundColor={"#ff4500"}
              leftIcon={<FaRedditAlien />}
              isLoading={loading}
              loadingText={"Connecting to Reddit..."}
              onClick={addRedditAccount}
            >
              Connect Reddit Account
            </Button>
          </Stack>
        </ModalBody>
        <ModalFooter></ModalFooter>
      </ModalContent>
    </Modal>
  );
}
