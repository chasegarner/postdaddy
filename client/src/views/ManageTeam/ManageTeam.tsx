import {
  Avatar,
  Box,
  Button,
  ButtonGroup,
  Divider,
  Flex,
  FormControl,
  FormErrorMessage,
  FormLabel,
  HStack,
  IconButton,
  Input,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Stack,
  Tag,
  TagCloseButton,
  TagLabel,
  Text,
  Textarea,
  useBreakpointValue,
  useColorModeValue,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import { replace, useFormik } from "formik";
import React from "react";
import { BsPlusLg } from "react-icons/bs";
import { FiMenu, FiPlus, FiTrash2 } from "react-icons/fi";
import { Card } from "../../components/Card";
import DialogBox from "../../components/DialogBox";
import RPTable, { Column } from "../../components/RPTable";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import {
  reloadUserInfo,
  Team,
  TeamRole,
  useUserInfo,
} from "../../context/UserInfoContext";
import { runDeleteRequest, runGetRequest, runPostRequest } from "../../utils";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import * as Yup from "yup";
import request from "superagent";
import { getActiveContextId, getActiveTeam } from "../../team";
import { NotPermittedView } from "../../components/NotPermittedView";
import { Paths } from "../../routes";
import { AccountsTable } from "../UserSettings/RedditAccountSettings";
import {
  ActionOption,
  ActionOptionStack,
} from "../../components/ActionOptionStack";

interface User {
  name: string;
  email: string;
  image: string;
  confirmed: boolean;
  role: TeamRole;
}

export function ManageTeam() {
  const userInfo = useUserInfo();
  const team = getActiveTeam(userInfo);

  if (!team) {
    return <Text>Unavailable.</Text>;
  }

  if (team.role == "member") {
    return <NotPermittedView />;
  }

  return (
    <Flex direction="column" align="stretch" px={10} pb={2}>
      <HeadingGroup
        title={`Team: ${team.name}`}
        description={"Manage this team."}
      />
      <Divider mt={4} mb={6}></Divider>
      <Stack spacing="10">
        <TeamDetails />
        <TeamMembers team={team} />
        <TeamRedditAccounts />
        <TeamSubscription />
        <TeamDangerZone />
      </Stack>
    </Flex>
  );
}

function TeamDetails() {
  return (
    <Stack as="section" spacing="6">
      <HeadingGroup title="Team Details" description="..." size={"xs"} />
      <Card></Card>
    </Stack>
  );
}

function TeamRedditAccounts() {
  const userData = useUserInfo();
  return (
    <Stack as="section" spacing="6">
      <HeadingGroup
        title="Reddit Accounts"
        description="Connect accounts to schedule content. Go to Reddit.com and sign into the account that you want to link, then return to this page to link the account."
        size={"xs"}
      />
      <AccountsTable
        accounts={userData.state.currentPlan.redditAccounts}
        readOnly={false}
      />
    </Stack>
  );
}

function TeamSubscription() {
  return (
    <Stack as="section" spacing="6">
      <HeadingGroup title="Team Subscription" description="..." size={"xs"} />
      <Card>...</Card>
    </Stack>
  );
}

interface TeamMembersProps {
  team: Team;
}

function TeamMembers(props: TeamMembersProps) {
  const disclosure = useDisclosure();
  const [users, setUsers] = React.useState<User[] | undefined>(undefined);
  const toast = useToast();

  async function getUsers1() {
    const users = await getUsers(props.team.id);
    setUsers(users);
  }

  React.useEffect(() => {
    getUsers1();
  }, []);

  function buildColumns(): Column<User>[] {
    return [
      {
        header: "User",
        transformer: (user) => {
          return (
            <HStack spacing="3">
              <Avatar src={user.image} name={user.email} boxSize="10" />
              <Box>
                <Text fontWeight="medium">{user.name}</Text>
                <Text color="muted">{user.email}</Text>
              </Box>
            </HStack>
          );
        },
      },
      {
        header: "Role",
        accessor: "role",
      },
      {
        header: "",
        transformer: (user) => {
          if (user.role === "owner") {
            return null;
          }
          const name = user.name === "" ? user.email : user.name;
          return (
            <Menu>
              <MenuButton
                as={IconButton}
                aria-label="Options"
                icon={<FiMenu />}
                variant="outline"
              />
              <MenuList>
                <MenuItem>
                  {user.role === "administrator"
                    ? "Remove as admin"
                    : "Promote to admin"}
                </MenuItem>
                <MenuItem
                  onClick={async () => {
                    const [success, response] = await deleteUsersFromTeam(
                      props.team.id,
                      [user.email]
                    );
                    if (success) {
                      generateNotification(
                        {
                          title: "User removed.",
                          description: `Removed user "${name}" successfully.`,
                          type: NotificationType.Success,
                          hasClose: true,
                        },
                        toast
                      );
                    } else {
                      generateNotification(
                        {
                          title: "User not removed.",
                          description: response.body["error"],
                          type: NotificationType.Error,
                          hasClose: true,
                        },
                        toast
                      );
                    }
                  }}
                >
                  {user.confirmed === true
                    ? "Remove user from team"
                    : "Revoke invite"}
                </MenuItem>
              </MenuList>
            </Menu>
          );
        },
      },
    ];
  }

  return (
    <>
      <Stack as="section" spacing="6">
        <HeadingGroup title="Team Members" description="..." size={"xs"} />
        <Box
          bg="bg-surface"
          boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
          borderRadius={useBreakpointValue({ base: "none", md: "lg" })}
        >
          <Stack spacing="5">
            <Box overflowX="auto">
              <RPTable
                rows={users}
                columns={buildColumns()}
                loadingRowCount={3}
              ></RPTable>
            </Box>
            <Box px={{ base: "4", md: "6" }} pb="5">
              <HStack spacing="3" justify="space-between">
                <ButtonGroup
                  spacing="3"
                  justifyContent="space-between"
                  width={{ base: "full", md: "auto" }}
                  variant="secondary"
                >
                  <Button
                    leftIcon={<BsPlusLg />}
                    variant={"solid"}
                    size="sm"
                    onClick={() => disclosure.onOpen()}
                  >
                    Invite users to team
                  </Button>
                </ButtonGroup>
              </HStack>
            </Box>
          </Stack>
        </Box>
      </Stack>
      <InviteUserDialog
        team={props.team}
        isOpen={disclosure.isOpen}
        onClose={disclosure.onClose}
      />
    </>
  );
}

async function getUsers(teamId: string) {
  const response = await runGetRequest(
    `https://api.${SERVICE_URL}/v1/team/users`,
    { team_id: teamId }
  );
  if (response.status === 200) {
    return response.body;
  }
  return undefined;
}

async function deleteUsersFromTeam(
  teamId: string,
  emails: string[]
): Promise<[boolean, request.Response]> {
  const response = await runDeleteRequest(
    `https://api.${SERVICE_URL}/v1/team/users`,
    { team_id: teamId, emails }
  );
  if (response.status === 200) {
    return [true, response];
  }
  return [false, response];
}

interface InviteUserDialogProps {
  team: Team;
  isOpen: boolean;
  onClose: () => void;
}

function InviteUserDialog(props: InviteUserDialogProps) {
  const formik = useFormik({
    initialValues: emptyTeamState,
    validationSchema: InviteSchema,
    onSubmit: async (values) => console.log(values),
    validateOnMount: true,
  });

  const [isLoading, setIsLoading] = React.useState(false);
  const [emails, setEmails] = React.useState<string[]>([]);
  const context = getActiveContextId();
  const initialFocusRef = React.useRef(null);
  const toast = useToast();
  const userInfo = useUserInfo();
  return (
    <>
      <DialogBox
        okButtonAction={async () => {
          if (!context) {
            return;
          }
          setIsLoading(true);
          const [succeeded, response] = await inviteUsers(
            emails,
            props.team.id,
            context
          );
          setIsLoading(false);
          if (succeeded) {
            generateNotification(
              {
                title: "Invites sent!",
                description: `Invited users successfully.`,
                type: NotificationType.Success,
                hasClose: true,
              },
              toast
            );
            reloadUserInfo(userInfo.dispatch);
            formik.resetForm();
            setEmails([]);
            props.onClose();
          } else {
            generateNotification(
              {
                title: "Could not invite users",
                description: response.body["error"],
                type: NotificationType.Error,
                hasClose: true,
              },
              toast
            );
          }
        }}
        title={`Invite users to ${props.team.name}`}
        isOpen={props.isOpen}
        onClose={() => {
          props.onClose();
          setEmails([]);
          formik.resetForm();
        }}
        modalProps={{
          initialFocusRef: initialFocusRef,
          closeOnEsc: !isLoading,
          closeOnOverlayClick: !isLoading,
        }}
        okButtonProps={{ isDisabled: emails.length === 0, isLoading }}
        cancelButtonProps={{ isDisabled: isLoading }}
        closeButtonProps={{ isDisabled: isLoading }}
      >
        <Stack spacing={4}>
          <FormControl
            isInvalid={
              formik.touched.email === true &&
              formik.values.email !== "" &&
              formik.errors.email !== undefined
            }
          >
            <FormLabel>Invitee Email Address</FormLabel>
            <HStack>
              <Input
                isDisabled={isLoading}
                ref={initialFocusRef}
                autoComplete="off"
                {...formik.getFieldProps("email")}
              ></Input>
              <IconButton
                aria-label="add email"
                icon={<FiPlus />}
                isDisabled={!formik.isValid}
                onClick={() => {
                  const email = formik.values.email.toLocaleLowerCase();
                  if (emails.includes(email)) {
                    return;
                  }
                  setEmails([
                    ...emails,
                    formik.values.email.toLocaleLowerCase(),
                  ]);
                  formik.setFieldValue("email", "");
                }}
              />
            </HStack>
            <FormErrorMessage>
              {formik.values.email !== "" && formik.errors.email}
            </FormErrorMessage>
          </FormControl>
          <Flex wrap={"wrap"} direction={"row"}>
            {emails.map((currentEmail) => (
              <Tag m={1}>
                <TagLabel whiteSpace={"nowrap"}>{currentEmail}</TagLabel>
                <TagCloseButton
                  onClick={() =>
                    setEmails(emails.filter((email) => email !== currentEmail))
                  }
                />
              </Tag>
            ))}
          </Flex>
        </Stack>
      </DialogBox>
    </>
  );
}

export const InviteSchema = Yup.object().shape({
  email: Yup.string().email().required(),
});

export interface InviteState extends Yup.InferType<typeof InviteSchema> {}

const emptyTeamState: InviteState = {
  email: "",
} as const;

async function inviteUsers(
  emails: string[],
  teamId: string,
  contextId: string
): Promise<[boolean, request.Response]> {
  const response = await runPostRequest(
    `https://api.${SERVICE_URL}/v1/teams/invite`,
    {
      emails: emails,
      team_id: teamId,
      contexts: [contextId],
    }
  );
  if (response.status === 200) {
    return [true, response];
  } else {
    return [false, response];
  }
  // TODO: Retrigger team page load
}

const dangerZoneOptions: ActionOption[] = [
  {
    name: "Delete all scheduled posts",
    description:
      "Deletes all currently scheduled posts from the queue. Does not delete content or records of completed posts.",
    actionLabel: "Delete posts",
    buttonColorScheme: "blue",
    onClick: async () => {
      // const response = await deleteScheduledPosts();
      // alert(response.statusCode);
    },
    implemented: false,
  },
  {
    name: "Delete team account",
    description:
      "Deletes your team with all content, all scheduled posts, and any other data associated with your team.",
    actionLabel: "Delete account",
    buttonColorScheme: "red",
    onClick: () => alert("Clicked"),
    implemented: false,
  },
];

export function TeamDangerZone() {
  return (
    <Stack as="section" spacing="6">
      <HeadingGroup
        title="Danger Zone"
        description="Irreversible and destructive actions"
        size={"xs"}
      />
      <Card>
        <ActionOptionStack actions={dangerZoneOptions} />
      </Card>
    </Stack>
  );
}
