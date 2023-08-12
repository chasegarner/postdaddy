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

export const PersonalDetails = (props: StackProps) => (
  <Stack as="section" spacing="6" {...props}>
    <HeadingGroup
      title="Personal Details"
      description="Update your account details and login credentials."
      size={"xs"}
    />
    <EditUserForm />
  </Stack>
);

const EditUserForm = () => {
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
      <Stack spacing="5" divider={<StackDivider />}>
        <FormControl id="name">
          <Grid templateColumns={"1fr 4fr"} gap={"5"} alignItems={"center"}>
            <GridItem>
              <Text fontSize={"sm"} color="emphasized" fontWeight="medium">
                Name
              </Text>{" "}
            </GridItem>
            <GridItem>
              <EditableField
                type="text"
                value={name}
                onChange={(e) => updateName(e)}
                onSubmit={async (updatedName) =>
                  await updateNameField(updatedName)
                }
              />
            </GridItem>
          </Grid>
        </FormControl>
        <FormControl id="email">
          <Grid templateColumns={"1fr 4fr"} gap={"5"} alignItems={"center"}>
            <GridItem>
              <Stack spacing="0.5" fontSize="sm">
                <Stack
                  alignItems={"center"}
                  direction="row"
                  spacing="1"
                  fontSize="sm"
                >
                  {!emailVerified && <WarningTwoIcon color={"yellow.400"} />}
                  <Text color="emphasized" fontWeight="medium">
                    Email
                  </Text>
                </Stack>
                {!emailVerified && (
                  <Text whiteSpace={"nowrap"}>Not verified!</Text>
                )}
              </Stack>
            </GridItem>
            <GridItem>
              <EditableField
                type={"email"}
                value={email}
                onChange={(e) => updateEmail(e)}
                onSubmit={async (updatedEmail) =>
                  await updateUserEmail(updatedEmail, user.email_verified)
                }
              />
            </GridItem>
          </Grid>
        </FormControl>
        <FormControl id="new-password">
          <Stack alignItems={"center"} justify="space-between" direction="row">
            <Text fontSize={"sm"} color="emphasized" fontWeight="medium">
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
        onClose={changePasswordDialogState.onClose}
        isOpen={changePasswordDialogState.isOpen}
      />
    </Card>
  );
};
