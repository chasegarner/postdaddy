import { Grid, GridItem, Input, Text, useToast } from "@chakra-ui/react";
import React from "react";
import DialogBox from "../../../../components/DialogBox";
import {
  showNotification,
  NotificationType,
} from "../../../../context/NotificationContext";
import { updateEmailAddress } from "../../../../api/user";
import {
  useApplicationData,
  useReloadApplicationState,
} from "../../../../context/ApplicationStateContext";
import { ManagableDialogProps } from "../../../../components/ActionDialog";

type Props = ManagableDialogProps & {};

export function ChangeEmailDialog(props: Props) {
  const { user } = useApplicationData();
  const reloadApplicationState = useReloadApplicationState();
  const toast = useToast();

  const [newEmailAddress, setNewEmailAddress] = React.useState("");
  const [touched, setTouched] = React.useState(false);
  const [awaiting, setAwaiting] = React.useState(false);
  const emailInputRef = React.useRef<HTMLInputElement>(null);

  async function updateUserEmail(
    newEmail: string,
    previouslyVerified: boolean,
  ) {
    setAwaiting(true);
    const [success] = await updateEmailAddress(newEmail.trim());
    if (success) {
      showNotification(
        {
          title: "Email update initiated",
          description: previouslyVerified
            ? `Click on the link sent to "${newEmail}" within the next 24 hours to confirm the email address change.`
            : `Click on the link sent to "${newEmail}" to verify your email address.`,
          type: NotificationType.Informational,
          hasClose: true,
        },
        toast,
        {
          autoclose: false,
          reference: {
            id: "update-email-successful",
            mode: "update",
          },
        },
      );
      await reloadApplicationState();
      props.onClose();
    } else {
      showNotification(
        {
          title: "Email update failed",
          description: "Failed to request an update to your email address.",
          type: NotificationType.Error,
          hasClose: true,
        },
        toast,
      );
    }
    setAwaiting(false);
  }

  const emailEmpty = newEmailAddress.trim() === "";
  const emailInvalid = emailEmpty || !newEmailAddress.trim().includes("@");

  function updateEmail() {
    return updateUserEmail(newEmailAddress, user.email_verified);
  }

  return (
    <DialogBox
      awaiting={awaiting}
      isOpen={props.isOpen}
      okButtonAction={updateEmail}
      okButtonProps={{ isDisabled: emailInvalid }}
      onClose={() => {
        props.onClose();
      }}
      title="Update Email Address"
      modalProps={{ initialFocusRef: emailInputRef }}
    >
      <Grid
        alignItems="center"
        columnGap="10"
        rowGap="2"
        templateColumns="1fr 4fr"
      >
        <GridItem>
          <Text
            as="label"
            color="emphasized"
            fontSize="sm"
            fontWeight="medium"
            htmlFor="old-password"
            whiteSpace="nowrap"
          >
            New Email Address
          </Text>
        </GridItem>
        <GridItem>
          <Input
            ref={emailInputRef}
            id="new-email"
            type="email"
            onChange={(e) => setNewEmailAddress(e.target.value)}
            onKeyDown={(e) => {
              if (emailInvalid) {
                return;
              }
              if (e.key === "Enter") {
                updateEmail();
              }
            }}
            onBlur={() => setTouched(true)}
          />
        </GridItem>
      </Grid>
      <Text color="red.400" fontSize="xs" mt="2">
        {emailInvalid && touched && !emailEmpty
          ? "Email address is invalid."
          : " "}
      </Text>
    </DialogBox>
  );
}
