import {
  Button,
  Container,
  Flex,
  FormControl,
  FormLabel,
  Input,
  Radio,
  RadioGroup,
  Stack,
  StackDivider,
  StackProps,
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

export const PersonalDetails = (props: StackProps) => (
  <Stack as="section" spacing="6" {...props}>
    <HeadingGroup
      title="Personal Details"
      description="Change your profile, request your data, and more"
      size={"xs"}
    />
    <Card>
      <EditUserForm></EditUserForm>
    </Card>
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

  return (
    <Container>
      <Stack spacing="5">
        <Stack spacing="5" divider={<StackDivider />}>
          <FormControl id="name">
            <Stack
              direction={{ base: "column", md: "row" }}
              spacing={{ base: "1.5", md: "8" }}
              justify="space-between"
            >
              <FormLabel variant="inline">Name</FormLabel>
              <Input
                onChange={(event) => updateName(event.target.value)}
                maxW={{ md: "3xl" }}
                defaultValue={userInfo.state.userInfo.name ?? ""}
              />
            </Stack>
          </FormControl>
          <FormControl id="email">
            <Stack
              direction={{ base: "column", md: "row" }}
              spacing={{ base: "1.5", md: "8" }}
              justify="space-between"
            >
              <FormLabel variant="inline">Email</FormLabel>
              <Input
                type="email"
                maxW={{ md: "3xl" }}
                defaultValue={userInfo.state.userInfo.email ?? ""}
                onChange={(event) => updateEmail(event.target.value)}
              />
            </Stack>
          </FormControl>
          <FormControl id="new-password">
            <Stack
              direction={{ base: "column", md: "row" }}
              spacing={{ base: "1.5", md: "8" }}
              justify="space-between"
            >
              <FormLabel variant="inline">Update Password</FormLabel>
              <Stack width={"100%"}>
                <Input type="new-password" maxW={{ md: "3xl" }} />
                <Input type="new-password-confirm" maxW={{ md: "3xl" }} />
              </Stack>
            </Stack>
          </FormControl>
          <Flex direction="row-reverse">
            <Button
              onClick={() => updateUser(email, userInfo.dispatch, toast)}
              variant="primary"
            >
              Save
            </Button>
          </Flex>
        </Stack>
      </Stack>
    </Container>
  );
};

async function updateUser(
  // name: string,
  new_email: string,
  userDispatch: ReturnType<typeof useUserInfo>["dispatch"],
  toast: ReturnType<typeof useToast>
) {
  const response = await runPutRequest(
    `https://api.${SERVICE_URL}/v1/user/update-email`,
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
