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
} from "@chakra-ui/react";
import * as React from "react";
import { reloadUserInfo, useUserInfo } from "../../context/UserInfoContext";
import { runPutRequest } from "../../utils";
import { Card } from "../../components/Card";
import { HeadingGroup } from "./HeadingGroup";
import {
  NotificationType,
  useNotificationInfo,
} from "../../context/NotificationContext";

export const PersonalDetails = (props: StackProps) => (
  <Stack as="section" spacing="6" {...props}>
    <HeadingGroup
      title="Personal Details"
      description="Change your profile, request your data, and more"
      size={"sm"}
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

  const notificationInfo = useNotificationInfo();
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
              onClick={() =>
                updateUser(
                  name,
                  email,
                  userInfo.dispatch,
                  notificationInfo.dispatch
                )
              }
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
  name: string,
  email: string,
  userDispatch: ReturnType<typeof useUserInfo>["dispatch"],
  notificationDispatch: ReturnType<typeof useNotificationInfo>["dispatch"]
) {
  const response = await runPutRequest(`https://api.${SERVICE_URL}/v1/user`, {
    name,
    email,
  });
  if (response.statusCode === 200) {
    notificationDispatch({
      type: "push",
      notification: {
        title: "User data updated",
        description: "Successfully updated user data.",
        type: NotificationType.Informational,
        hasClose: true,
      },
    });
  }
  reloadUserInfo(userDispatch);
}
