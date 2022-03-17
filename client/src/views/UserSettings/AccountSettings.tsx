import {
  Button,
  Container,
  Flex,
  FormControl,
  FormLabel,
  Input,
  Stack,
  StackDivider,
  StackProps,
} from "@chakra-ui/react";
import * as React from "react";
import { reloadUserInfo, useUserInfo } from "../../context/UserInfoContext";
import { runPutRequest } from "../../utils";
import { Card } from "../../components/Card";
import { HeadingGroup } from "./HeadingGroup";

export const AccountSettings = (props: StackProps) => (
  <Stack as="section" spacing="6" {...props}>
    <HeadingGroup
      title="Account Settings"
      description="Change your profile, request your data, and more"
    />
    <Card>
      <EditUserForm></EditUserForm>
    </Card>
  </Stack>
);

const EditUserForm = () => {
  const userInfo = useUserInfo();
  const [name, updateName] = React.useState<string>(userInfo.state.name ?? "");
  const [email, updateEmail] = React.useState<string>(
    userInfo.state.email ?? ""
  );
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
                defaultValue={userInfo.state.name ?? ""}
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
                defaultValue={userInfo.state.email ?? ""}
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
              onClick={() => updateUser(name, email, userInfo.dispatch)}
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
  dispatch: ReturnType<typeof useUserInfo>["dispatch"]
) {
  const response = await runPutRequest(
    "https://api.of-tools-beta.xyz/v1/user",
    { name, email }
  );
  reloadUserInfo(dispatch);
}
