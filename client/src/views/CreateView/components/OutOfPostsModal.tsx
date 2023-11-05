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
  dateRange: {
    start: string;
    end: string;
  };
  limit: number;
};

type Props = ManagableDialogProps & OwnProps;

export function OutOfPostsModal(props: Props) {
  const { dateRange, limit, isOpen, onClose, onCloseComplete } = props;

  const appContext = useApplicationContext();
  const isDesktop = useIsDesktop();
  const { timezone, use24HourTime } = useDatePreferences();

  const isPaidUser = appContext.subscription.current !== null;
  const isCapped =
    appContext.subscription.current !== null &&
    appContext.subscription.current.capped === true;
  const isEmailVerified =
    appContext.subscription.current !== null ||
    appContext.user.email_verified === true;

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
          <Text>{isCapped ? "Out of Posts" : "Unlock More Posts!"}</Text>
        </ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Stack spacing="4">
            {/* TODO: When draft posting is available, change the behavior from opening a new window to saving as a draft and navigating directly to the subscriptions pane. Better yet, support upgrading inline.*/}
            <Text>
              You've reached your limit of {limit.toLocaleString()} post
              {limit === 1 ? "" : "s"} for the selected period (
              {`${makeVeryShortFormatDate(
                dateRange.start,
                timezone,
                use24HourTime,
              )} - ${makeVeryShortFormatDate(
                dateRange.end,
                timezone,
                use24HourTime,
              )}`}
              ).
            </Text>
            {isPaidUser && isCapped && (
              <Text>Select a different date and try again.</Text>
            )}
            {isPaidUser && !isCapped && (
              <Text fontWeight="medium">
                Upgrade your plan to unlock more posts per period, or select a
                different date and try again.
              </Text>
            )}
            {!isPaidUser && isEmailVerified && (
              <Text fontWeight="medium">
                Upgrade to a paid plan to unlock up to{" "}
                {maxPosts.toLocaleString()} posts per month!
              </Text>
            )}
            {!isPaidUser && !isEmailVerified && (
              <Text fontWeight="medium">
                Verify your email address to raise your free post limit to 5 per
                month, or upgrade to a paid plan to unlock up to{" "}
                {maxPosts.toLocaleString()} posts per month!
              </Text>
            )}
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
            {!isCapped && (
              <Button
                rightIcon={<FaExternalLinkAlt />}
                colorScheme="green"
                onClick={() => window.open(Paths.Subscription, "_blank")}
                ref={activeButtonRef}
              >
                {isPaidUser
                  ? "Upgrade Subscription"
                  : "See Subscription Options"}
              </Button>
            )}
            <Button
              ref={isCapped ? activeButtonRef : undefined}
              variant="outline"
              onClick={onClose}
            >
              Select a different date
            </Button>
          </Stack>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
