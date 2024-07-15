import { Grid, GridItem, Input, Text, useToast } from "@chakra-ui/react";
import React from "react";
import DialogBox from "../../../../components/DialogBox";
import {
  showNotification,
  NotificationType,
  showErrorNotification,
} from "../../../../context/NotificationContext";
import { updateUserName } from "../../../../api/user";
import {
  useApplicationData,
  useReloadApplicationState,
} from "../../../../context/ApplicationStateContext";
import { ManagableDialogProps } from "../../../../components/ActionDialog";

type Props = ManagableDialogProps & {};

export function ChangeNameDialog(props: Props) {
  const { user } = useApplicationData();
  const reloadApplicationState = useReloadApplicationState();
  const toast = useToast();

  const [newName, setNewName] = React.useState(user.name);
  const [awaiting, setAwaiting] = React.useState(false);
  const nameInputRef = React.useRef<HTMLInputElement>(null);

  async function updateNameField(name: string) {
    setAwaiting(true);
    const [success, response] = await updateUserName(name.trim());
    if (success) {
      showNotification(
        {
          title: "Name Updated",
          description: "Name was updated successfully.",
          type: NotificationType.Success,
          hasClose: true,
        },
        toast,
      );
      props.onClose();
    } else {
      showErrorNotification(toast, "Name not updated.", response);
    }
    await reloadApplicationState();
    setAwaiting(false);
  }

  function updateName() {
    return updateNameField(newName);
  }

  return (
    <DialogBox
      awaiting={awaiting}
      isOpen={props.isOpen}
      okButtonAction={updateName}
      onClose={() => {
        props.onClose();
      }}
      title="Update Name"
      modalProps={{ initialFocusRef: nameInputRef }}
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
            Name
          </Text>
        </GridItem>
        <GridItem>
          <Input
            ref={nameInputRef}
            id="new-name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                updateName();
              }
            }}
          />
        </GridItem>
      </Grid>
    </DialogBox>
  );
}
