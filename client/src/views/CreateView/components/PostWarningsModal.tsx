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
import { FaExternalLinkAlt } from "react-icons/fa";
import { PostWarning } from "../../../api/post";

type OwnProps = {
  submitAnyway: () => Promise<void>;
  warnings: PostWarning[];
};

type Props = ManagableDialogProps & OwnProps;

export function PostWarningsModal(props: Props) {
  const { submitAnyway, warnings, isOpen, onClose, onCloseComplete } = props;

  const isDesktop = useIsDesktop();

  const activeButtonRef = React.useRef(null);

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
          <Text>Post Recommendations</Text>
        </ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Stack spacing="4">
            <Text>
              PostDaddy has analyzed the contents and context of your post and
              recommends addressing the following issues before scheduling it:
            </Text>
            <Text>
              You can edit the post to address these recommendations or submit
              the post as-is.
            </Text>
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
              colorScheme="yellow"
              onClick={async () => {
                onClose();
                await submitAnyway();
              }}
            >
              Submit anyway
            </Button>
            <Button
              ref={activeButtonRef}
              variant={"outline"}
              rightIcon={<FaExternalLinkAlt />}
              onClick={() => {
                onClose();
              }}
            >
              Edit post
            </Button>
          </Stack>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
