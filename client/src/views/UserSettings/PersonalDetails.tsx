import {
  Button,
  Container,
  Flex,
  FormControl,
  FormLabel,
  Grid,
  GridItem,
  Input,
  Radio,
  RadioGroup,
  Stack,
  StackDivider,
  StackProps,
  Text,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import * as React from "react";
import { reloadUserInfo, useUserInfo } from "../../context/UserInfoContext";
import { runPostRequest, runPutRequest } from "../../utils";
import { Card } from "../../components/Card";
import { HeadingGroup } from "./HeadingGroup";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import { WarningTwoIcon } from "@chakra-ui/icons";
import { FiSend } from "react-icons/fi";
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
  const [useTwentyFourHourTime, setUseTwentyFourHourTime] =
    React.useState<boolean>(
      // userInfo.state.userInfo.useTwentyFourHourTime ?? ""
      false
    );

  const toast = useToast();

  const emailVerified = userInfo.state.userInfo.emailVerified !== false;

  const changePasswordDialogState = useDisclosure();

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
              <Input
                onChange={(event) => updateName(event.target.value)}
                maxW={{ md: "3xl" }}
                defaultValue={userInfo.state.userInfo.name ?? ""}
              />{" "}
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
              {/* <EditableField
                type={"email"}
                value={userInfo.state.userInfo.email ?? ""}
                onSubmit={async (updatedEmail) =>
                  await updateEmailAddress(
                    updatedEmail,
                    userInfo.dispatch,
                    toast
                  )
                }
              /> */}
              <Input
                type="email"
                defaultValue={userInfo.state.userInfo.email ?? ""}
                onChange={(event) => updateEmail(event.target.value)}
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
        <Stack direction="row-reverse" spacing={"2"}>
          <Button
            size={"sm"}
            onClick={async () => {
              if (name.trim() !== userInfo.state.userInfo.name) {
                await updateNameField(name, userInfo.dispatch, toast);
              }
              if (email.trim() !== userInfo.state.userInfo.email) {
                await updateEmailAddress(email, userInfo.dispatch, toast);
              }
            }}
            variant="primary"
          >
            Save
          </Button>
          {!emailVerified && (
            <Button
              leftIcon={<FiSend />}
              size="sm"
              colorScheme={"green"}
              onClick={async () => {
                const response = await runPostRequest(
                  `https://api.${SERVICE_URL}/v1/user/email/resend-verify`
                );
                if (response.status === 200) {
                  generateNotification(
                    {
                      title: "Confirmation email resent",
                      description:
                        "Check your email for the confirmation link.",
                      type: NotificationType.Informational,
                      hasClose: true,
                    },
                    toast
                  );
                }
              }}
            >
              Resend verification email
            </Button>
          )}
        </Stack>
      </Stack>
      <ChangePasswordDialog
        onClose={changePasswordDialogState.onClose}
        isOpen={changePasswordDialogState.isOpen}
      />
    </Card>
  );
};

async function updateNameField(
  name: string,
  userDispatch: ReturnType<typeof useUserInfo>["dispatch"],
  toast: ReturnType<typeof useToast>
) {
  const response = await runPutRequest(`https://api.${SERVICE_URL}/v1/user`, {
    name,
  });
  if (response.statusCode === 200) {
    // TODO: This notification shouldn't autoclose.
    generateNotification(
      {
        title: "Name Updated",
        description: "Name was updates successfully.",
        type: NotificationType.Success,
        hasClose: true,
      },
      toast
    );
  }
  reloadUserInfo(userDispatch);
}

async function updateEmailAddress(
  new_email: string,
  userDispatch: ReturnType<typeof useUserInfo>["dispatch"],
  toast: ReturnType<typeof useToast>
) {
  const response = await runPutRequest(
    `https://api.${SERVICE_URL}/v1/user/email/update`,
    {
      new_email,
    }
  );
  if (response.statusCode === 200) {
    // TODO: This notification shouldn't autoclose.
    generateNotification(
      {
        title: "Email update initiated",
        description: `Click on the link sent to "${new_email}" within the next 24 hours to confirm the email address change.`,
        type: NotificationType.Informational,
        hasClose: true,
      },
      toast
    );
  }
  reloadUserInfo(userDispatch);
}
