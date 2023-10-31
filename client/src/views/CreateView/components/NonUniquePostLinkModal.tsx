import {
  Button,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Stack,
  Text,
} from "@chakra-ui/react";
import React from "react";
import { useIsDesktop } from "../../../hooks/desktop";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import {
  useApplicationContext,
  useDatePreferences,
} from "../../../context/UserInfoContext";
import { FaExternalLinkAlt } from "react-icons/fa";
import { makeVeryShortFormatDate } from "../../../utilities/date";
import { Paths } from "../../../routes";

type OwnProps = {
  submitAnyway: () => Promise<void>;
};

type Props = ManagableDialogProps & OwnProps;

export function NonUniquePostLinkModal(props: Props) {
  const { submitAnyway, isOpen, onClose, onCloseComplete } = props;

  const appContext = useApplicationContext();
  const isDesktop = useIsDesktop();
  const { timezone, use24HourTime } = useDatePreferences();

  const activeButtonRef = React.useRef(null);

  const maxPosts = 2500;

  return (
    <Modal
      closeOnEsc
      closeOnOverlayClick
      initialFocusRef={activeButtonRef}
      isCentered={!isDesktop}
      isOpen={isOpen}
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      size="xl"
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect="none" pb={2}>
          <Text>...</Text>
        </ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Stack spacing="4">
            {/* TODO: When draft posting is available, change the behavior from opening a new window to saving as a draft and navigating directly to the subscriptions pane. Better yet, support upgrading inline.*/}
            <Text></Text>
          </Stack>
        </ModalBody>
        <ModalFooter>
          <Stack
            flex={1}
            justify={isDesktop ? "right" : undefined}
            align="stretch"
            direction="column"
            spacing={2}
          >
            <Button
              rightIcon={<FaExternalLinkAlt />}
              colorScheme="green"
              onClick={() => window.open(Paths.Subscription, "_blank")}
              ref={activeButtonRef}
            >
              See Subscription Options
            </Button>
            <Button
              variant="outline"
              onClick={async () => {
                onClose();
                await submitAnyway();
              }}
            >
              Submit anyway
            </Button>
          </Stack>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
