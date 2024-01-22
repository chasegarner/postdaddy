import {
  Button,
  HStack,
  Icon,
  Link,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Stack,
  Text,
  useColorModeValue,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { useIsDesktop } from "../../hooks/desktop";
import { BsPencilSquare } from "react-icons/bs";
import { useNavigate } from "react-router-dom";
import { Paths } from "../../routes";
import { ManagableDialogProps } from "../../components/ActionDialog";
import {
  NotificationType,
  showNotification,
} from "../../context/NotificationContext";

type OwnProps = {
  accountName: string;
  clearState: () => void;
};

type Props = ManagableDialogProps & OwnProps;

export function AccountConnectedModal(props: Props) {
  const { accountName, clearState, isOpen, onClose, onCloseComplete } = props;

  const navigate = useNavigate();
  const isDesktop = useIsDesktop();
  const toast = useToast();

  const createPostButtonRef = React.useRef(null);
  const linkColor = useColorModeValue("blue.600", "blue.200");
  const iconColor = useColorModeValue("black", "white");

  return (
    <Modal
      closeOnEsc={false}
      closeOnOverlayClick={false}
      initialFocusRef={createPostButtonRef}
      isCentered={!isDesktop}
      isOpen={isOpen}
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      size="xl"
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect="none" pb={2}>
          <Text>Account Connected</Text>
        </ModalHeader>
        <ModalBody>
          <Stack spacing="4">
            <Text>
              You can now schedule posts to Reddit with{" "}
              <Text fontWeight="semibold" as="span">
                u/{accountName}!
              </Text>
            </Text>
            <Text>
              The Free Plan includes 2 free posts per month. Verify your email
              address to increase the limit to 5 posts per month.
            </Text>
            <Text>
              If you need more posts or need to connect more Reddit accounts,{" "}
              <Link
                fontWeight="medium"
                color={linkColor}
                onClick={() => {
                  clearState();
                  navigate(Paths.Subscription);
                  onClose();
                }}
              >
                check out our paid plans
              </Link>
              .
            </Text>
            <Text>
              Start by scheduling a post now, or take a look around first.
            </Text>
          </Stack>
        </ModalBody>
        <ModalFooter>
          <Stack
            flex={1}
            justify={isDesktop ? "right" : undefined}
            align="stretch"
            direction="column-reverse"
            spacing={2}
          >
            <Button
              variant="outline"
              onClick={() => {
                showNotification(
                  {
                    title: "Scheduling a Post",
                    description: (
                      <Text>
                        You can schedule a post later by clicking on the{" "}
                        <Icon
                          color={iconColor}
                          boxSize={3}
                          as={BsPencilSquare}
                        ></Icon>{" "}
                        icon in the sidebar.
                      </Text>
                    ),
                    type: NotificationType.Informational,
                    hasClose: true,
                  },
                  toast,
                  {
                    autoclose: false,
                  },
                );
                clearState();
                onClose();
              }}
              flexGrow={1}
            >
              Explore PostDaddy
            </Button>
            <Button
              colorScheme="blue"
              leftIcon={<BsPencilSquare />}
              onClick={() => {
                clearState();
                navigate(Paths.CreatePost);
                onClose();
              }}
              flexGrow={1}
              ref={createPostButtonRef}
            >
              Create Post
            </Button>
          </Stack>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
