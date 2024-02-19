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
import { Paths } from "../../../routes";
import { ContentUsedWarning } from "../../../api/warnings";
import { FiEdit } from "react-icons/fi";

type OwnProps = {
  submitAnyway: () => Promise<void>;
  subreddit: string;
  warning: ContentUsedWarning;
};

type Props = ManagableDialogProps & OwnProps;

export function NonUniquePostLinkModal(props: Props) {
  const { submitAnyway, subreddit, warning, isOpen, onClose, onCloseComplete } =
    props;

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
          <Text>Media Previously Scheduled</Text>
        </ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Stack spacing="4">
            {/* TODO: When draft posting is available, change the behavior from opening a new window to saving as a draft and navigating directly to the subscriptions pane. Better yet, support upgrading inline.*/}
            <Text>
              You have previously scheduled{" "}
              {warning.post_count === 1
                ? "a post"
                : `${warning.post_count.toLocaleString()} posts`}{" "}
              that use{warning.post_count === 1 ? "s" : ""}{" "}
              {warning.filename === null ? (
                "this file"
              ) : (
                <>
                  "
                  <Text as="span" fontWeight={"medium"}>
                    {warning.filename}
                  </Text>
                  "
                </>
              )}
              . In some cases,{" "}
              {warning.post_count === 1 ? "both posts" : "each post"} may use
              the same link to this media.
            </Text>
            <Text>
              Depending on the moderator settings for{" "}
              <Text as="span" fontWeight={"medium"}>
                r/{subreddit}
              </Text>
              , this post may be automatically marked as spam if Reddit detects
              that the link has been posted previously.
            </Text>
            <Text>
              Upgrade to a paid plan to unlock automatic, unique media links for
              all posts, or submit the post anyway.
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
              ref={activeButtonRef}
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
              rightIcon={<FiEdit />}
              onClick={() => {
                onClose();
              }}
            >
              Edit post
            </Button>
            <Button
              variant={"outline"}
              rightIcon={<FaExternalLinkAlt />}
              onClick={() => {
                window.open(Paths.Subscription, "_blank");
              }}
            >
              See Subscription Options
            </Button>
          </Stack>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
