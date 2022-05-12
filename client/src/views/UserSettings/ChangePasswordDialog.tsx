import { Grid, GridItem, Input, Text, useToast } from "@chakra-ui/react";
import React from "react";
import DialogBox from "../../components/DialogBox";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import { runPostRequest } from "../../utils";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export function ChangePasswordDialog(props: Props) {
  const toast = useToast();
  const [oldPassword, updateOldPassword] = React.useState("");
  const [newPassword, updateNewPassword] = React.useState("");
  const [confirmedNewPassword, updateConfirmedNewPassword] = React.useState("");
  const [awaiting, setAwaiting] = React.useState(false);

  function isOkButtonEnabled() {
    return (
      oldPassword.length >= 8 &&
      newPassword.length >= 8 &&
      newPassword === confirmedNewPassword
    );
  }

  function close() {
    props.onClose();
    updateNewPassword("");
    updateOldPassword("");
    updateConfirmedNewPassword("");
  }

  async function updatePassword() {
    if (confirmedNewPassword != newPassword) {
      return;
    }
    setAwaiting(true);
    const response = await runPostRequest(
      `https://api.${SERVICE_URL}/v1/user/password/update`,
      {
        old_password: oldPassword,
        new_password: newPassword,
      }
    );
    if (response.statusCode === 200) {
      generateNotification(
        {
          title: "Password Updated",
          description: "Password was updated successfully.",
          type: NotificationType.Success,
          hasClose: true,
        },
        toast
      );
      close();
    } else {
      alert(response.body["error"]);
    }
    setAwaiting(false);
  }

  return (
    <DialogBox
      title="Change Password"
      isOpen={props.isOpen}
      onClose={close}
      okButtonAction={() => updatePassword()}
      awaiting={awaiting}
      okButtonProps={{ isDisabled: !isOkButtonEnabled() }}
      trapFocus={false}
    >
      <form>
        <Grid
          alignItems={"center"}
          columnGap={"10"}
          rowGap={"2"}
          templateColumns={"1fr 4fr"}
        >
          <GridItem>
            <Text
              as={"label"}
              htmlFor="old-password"
              whiteSpace={"nowrap"}
              fontSize={"sm"}
              color="emphasized"
              fontWeight="medium"
            >
              Old Password
            </Text>
          </GridItem>
          <GridItem>
            <Input
              id="old-password"
              type={"password"}
              value={oldPassword}
              autoComplete="current-password"
              onChange={(event) => updateOldPassword(event.target.value)}
            ></Input>
          </GridItem>
          <GridItem>
            <Text
              as={"label"}
              htmlFor="new-password"
              whiteSpace={"nowrap"}
              fontSize={"sm"}
              color="emphasized"
              fontWeight="medium"
            >
              New Password
            </Text>
          </GridItem>
          <GridItem>
            <Input
              id="new-password"
              type={"password"}
              // @ts-ignore
              passwordrules="minlength: 8; maxlength: 255;"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => updateNewPassword(event.target.value)}
            ></Input>
          </GridItem>
          <GridItem>
            <Text
              as={"label"}
              htmlFor="confirm-password"
              whiteSpace={"nowrap"}
              fontSize={"sm"}
              color="emphasized"
              fontWeight="medium"
            >
              Confirm Password
            </Text>
          </GridItem>
          <GridItem>
            <Input
              id="confirm-password"
              type={"password"}
              autoComplete="new-password"
              value={confirmedNewPassword}
              onChange={(event) =>
                updateConfirmedNewPassword(event.target.value)
              }
            ></Input>
          </GridItem>
        </Grid>
      </form>
    </DialogBox>
  );
}
