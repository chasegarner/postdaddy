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
import { reloadUserInfo, useUserInfo } from "../../context/UserInfoContext";
import { runPutRequest } from "../../utils";
import { Card } from "../../components/Card";
import { HeadingGroup } from "./HeadingGroup";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import { WarningTwoIcon } from "@chakra-ui/icons";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { EditableField } from "../../components/EditableField";

export const PersonalDetails = (props: StackProps) => (
  <Stack as="section" spacing="6" {...props}>
    <HeadingGroup
      title="Personal Details"
      description="Change your profile, request your data, and more"
      size={"xs"}
    />
    <EditUserForm />
  </Stack>
);

const EditUserForm = () => {
  const userInfo = useUserInfo();
  const [name, updateName] = React.useState<string>(
    userInfo.state.userInfo.name ?? ""
  );
  const [email, updateEmail] = React.useState<string>(
    userInfo.state.userInfo.email ?? ""
  );

  const toast = useToast();

  const emailVerified = userInfo.state.userInfo.emailVerified !== false;

  const changePasswordDialogState = useDisclosure();

  React.useEffect(() => {
    updateName(userInfo.state.userInfo.name ?? "");
    updateEmail(userInfo.state.userInfo.email ?? "");
  }, [userInfo]);

  async function updateNameField(name: string) {
    const response = await runPutRequest(`https://api.${SERVICE_URL}/v1/user`, {
      name,
    });
    if (response.statusCode === 200) {
      generateNotification(
        {
          title: "Name Updated",
          description: "Name was updated successfully.",
          type: NotificationType.Success,
          hasClose: true,
        },
        toast
      );
    } else {
      generateNotification(
        {
          title: "Name not updated.",
          description: response.body["error"],
          type: NotificationType.Error,
          hasClose: true,
        },
        toast
      );
    }
    reloadUserInfo(userInfo.dispatch);
  }

  async function updateEmailAddress(
    new_email: string,
    previouslyVerified: boolean
  ) {
    const response = await runPutRequest(
      `https://api.${SERVICE_URL}/v1/user/email/update`,
      {
        new_email,
      }
    );
    if (response.statusCode === 200) {
      generateNotification(
        {
          title: "Email update initiated",
          description: previouslyVerified
            ? `Click on the link sent to "${new_email}" within the next 24 hours to apply the email address change.`
            : `Click on the link sent to "${new_email}" to verify your email address.`,
          type: NotificationType.Informational,
          hasClose: true,
        },
        toast,
        false
      );
      reloadUserInfo(userInfo.dispatch);
    } else {
      generateNotification(
        {
          title: "Email update failed",
          description: "Failed to request an update to your email address.",
          type: NotificationType.Error,
          hasClose: true,
        },
        toast
      );
      updateEmail(userInfo.state.userInfo.email ?? "");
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
              {userInfo.state.userInfo.email !== undefined && (
                <EditableField
                  type="text"
                  value={name ?? userInfo.state.userInfo.name}
                  onChange={(e) => updateName(e)}
                  onSubmit={async (updatedName) =>
                    await updateNameField(updatedName)
                  }
                />
              )}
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
              {userInfo.state.userInfo.email !== undefined && (
                <EditableField
                  type={"email"}
                  value={email ?? userInfo.state.userInfo.email}
                  onChange={(e) => updateEmail(e)}
                  onSubmit={async (updatedEmail) =>
                    await updateEmailAddress(
                      updatedEmail,
                      userInfo.state.userInfo.emailVerified ?? false
                    )
                  }
                />
              )}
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
