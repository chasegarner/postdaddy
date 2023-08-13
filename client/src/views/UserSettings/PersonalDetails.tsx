import {
  Button,
  FormControl,
  Grid,
  GridItem,
  Stack,
  StackDivider,
  StackProps,
  Text,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import * as React from "react";
import {
  useContextDispatch,
  reloadUserInfo,
  useApplicationContext,
} from "../../context/UserInfoContext";
import { Card } from "../../components/Card";
import { HeadingGroup } from "./HeadingGroup";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../context/NotificationContext";
import { WarningTwoIcon } from "@chakra-ui/icons";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { EditableField } from "../../components/EditableField";
import { updateEmailAddress, updateUserAttributes } from "../../api/user";

export function PersonalDetails(props: StackProps) {
  return (
    <Stack as="section" spacing="6" {...props}>
      <HeadingGroup
        description="Update your account details and login credentials."
        size="xs"
        title="Personal Details"
      />
      <EditUserForm />
    </Stack>
  );
}

function EditUserForm() {
  const { user } = useApplicationContext();
  const contextDispatch = useContextDispatch();
  const [name, updateName] = React.useState<string>(user.name);
  const [email, updateEmail] = React.useState<string>(user.email);

  const toast = useToast();

  const emailVerified = user.email_verified;

  const changePasswordDialogState = useDisclosure();

  React.useEffect(() => {
    updateName(user.name);
    updateEmail(user.email);
  }, [user]);

  async function updateNameField(name: string) {
    const [success, response] = await updateUserAttributes(name);
    if (success) {
      generateNotification(
        {
          title: "Name Updated",
          description: "Name was updated successfully.",
          type: NotificationType.Success,
          hasClose: true,
        },
        toast,
      );
    } else {
      showApiError(toast, "Name not updated.", response);
    }
    reloadUserInfo(contextDispatch);
  }

  async function updateUserEmail(
    newEmail: string,
    previouslyVerified: boolean,
  ) {
    const [success, response] = await updateEmailAddress(newEmail);
    if (success) {
      generateNotification(
        {
          title: "Email update initiated",
          description: previouslyVerified
            ? `Click on the link sent to "${newEmail}" within the next 24 hours to apply the email address change.`
            : `Click on the link sent to "${newEmail}" to verify your email address.`,
          type: NotificationType.Informational,
          hasClose: true,
        },
        toast,
        false,
      );
      reloadUserInfo(contextDispatch);
    } else {
      generateNotification(
        {
          title: "Email update failed",
          description: "Failed to request an update to your email address.",
          type: NotificationType.Error,
          hasClose: true,
        },
        toast,
      );
      updateEmail(user.email);
    }
  }

  return (
    <Card>
      <Stack divider={<StackDivider />} spacing="5">
        <FormControl id="name">
          <Grid alignItems="center" gap="5" templateColumns="1fr 4fr">
            <GridItem>
              <Text color="emphasized" fontSize="sm" fontWeight="medium">
                Name
              </Text>{" "}
            </GridItem>
            <GridItem>
              <EditableField
                onChange={(e) => updateName(e)}
                onSubmit={async (updatedName) =>
                  await updateNameField(updatedName)
                }
                type="text"
                value={name}
              />
            </GridItem>
          </Grid>
        </FormControl>
        <FormControl id="email">
          <Grid alignItems="center" gap="5" templateColumns="1fr 4fr">
            <GridItem>
              <Stack fontSize="sm" spacing="0.5">
                <Stack
                  alignItems="center"
                  direction="row"
                  fontSize="sm"
                  spacing="1"
                >
                  {!emailVerified && <WarningTwoIcon color="yellow.400" />}
                  <Text color="emphasized" fontWeight="medium">
                    Email
                  </Text>
                </Stack>
                {!emailVerified && (
                  <Text whiteSpace="nowrap">Not verified!</Text>
                )}
              </Stack>
            </GridItem>
            <GridItem>
              <EditableField
                onChange={(e) => updateEmail(e)}
                onSubmit={async (updatedEmail) =>
                  await updateUserEmail(updatedEmail, user.email_verified)
                }
                type="email"
                value={email}
              />
            </GridItem>
          </Grid>
        </FormControl>
        <FormControl id="new-password">
          <Stack alignItems="center" direction="row" justify="space-between">
            <Text color="emphasized" fontSize="sm" fontWeight="medium">
              Password
            </Text>
            <Button
              onClick={() => changePasswordDialogState.onOpen()}
              size="sm"
            >
              Update
            </Button>
          </Stack>
        </FormControl>
      </Stack>
      <ChangePasswordDialog
        isOpen={changePasswordDialogState.isOpen}
        onClose={changePasswordDialogState.onClose}
      />
    </Card>
  );
}
