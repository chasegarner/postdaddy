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
  Grid,
  GridItem,
  HStack,
  IconButton,
  Input,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Stack,
  StackDivider,
  Tag,
  TagCloseButton,
  TagLabel,
  Text,
  useBreakpointValue,
  useColorModeValue,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import { useFormik } from "formik";
import React from "react";
import { BsPlusLg } from "react-icons/bs";
import { FiMenu, FiPlus } from "react-icons/fi";
import { Card } from "../../components/Card";
import DialogBox from "../../components/DialogBox";
import RpTable, { Column } from "../../components/BaseTable";
import {
  showNotification,
  NotificationType,
  showErrorNotification,
} from "../../context/NotificationContext";
import {
  useApplicationContext,
  useReloadApplicationState,
} from "../../context/UserInfoContext";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import * as Yup from "yup";
import { getActiveContextId, getActiveTeam } from "../../team";
import { NotPermittedView } from "../../components/NotPermittedView";
import {
  ActionOption,
  ActionOptionStack,
} from "../../components/ActionOptionStack";
import { EditableField } from "../../components/EditableField";
import {
  deleteUsersFromTeam,
  demoteUser,
  getUsers,
  inviteUsers,
  promoteUser,
  updateTeam,
  User,
} from "../../api/team";
import { Team } from "../../model/app-context";
import { useActionModal } from "../../components/ActionDialog";
import { setPageTitle } from "../../utilities/title";
import { RedditAccountsTable } from "../UserSettings/Social/reddit/RedditAccountsTable";

export function ManageTeam() {
  const appContext = useApplicationContext();
  const team = getActiveTeam(appContext);

  if (!team) {
    return <Text>Unavailable.</Text>;
  }

  if (team.role === "member") {
    return <NotPermittedView />;
  }

  return (
    <>
      <HeadingGroup
        description="Manage this team."
        title={`Team: ${team.name}`}
      />
      <Divider mb={6} mt={4} />
      <Stack spacing="10">
        <TeamDetails team={team} />
        <TeamMembers team={team} />
        <TeamRedditAccounts />
        <TeamSubscription />
        {/* <TeamDangerZone /> */}
      </Stack>
    </>
  );
}

interface TeamDetailsProps {
  team: Team;
}

function TeamDetails(props: TeamDetailsProps) {
  const toast = useToast();
  const [updatedName, setUpdatedName] = React.useState(props.team.name);
  const [updatedDescription, setUpdatedDescription] = React.useState(
    props.team.description,
  );
  const reloadApplicationState = useReloadApplicationState();

  React.useEffect(() => {
    setPageTitle("Manage Team");
  }, []);

  return (
    <Stack as="section" spacing="6">
      <HeadingGroup size="xs" title="Team Details" />
      <Card>
        <Stack divider={<StackDivider />} spacing="5">
          <FormControl id="name">
            <Grid alignItems="center" gap="5" templateColumns="1fr 4fr">
              <GridItem>
                <Text color="emphasized" fontSize="sm" fontWeight="medium">
                  Name
                </Text>
              </GridItem>
              <GridItem>
                <EditableField
                  onChange={(e) => setUpdatedName(e)}
                  onSubmit={async (updatedName) => {
                    const [success, response] = await updateTeam(
                      props.team.id,
                      updatedName,
                    );
                    if (success) {
                      setUpdatedName(updatedName);
                      await reloadApplicationState();
                    } else {
                      showErrorNotification(
                        toast,
                        "Failed to update team name.",
                        response,
                      );
                    }
                  }}
                  type="text"
                  value={updatedName}
                />
              </GridItem>
              <GridItem>
                <Text color="emphasized" fontSize="sm" fontWeight="medium">
                  Description
                </Text>
              </GridItem>
              <GridItem>
                <EditableField
                  onChange={(e) => setUpdatedDescription(e)}
                  onSubmit={async (updatedDescription) => {
                    const [success, response] = await updateTeam(
                      props.team.id,
                      undefined,
                      updatedDescription,
                    );
                    if (success) {
                      await reloadApplicationState();
                    } else {
                      showErrorNotification(
                        toast,
                        "Failed to update team description.",
                        response,
                      );
                    }
                  }}
                  type="text"
                  value={updatedDescription}
                />
              </GridItem>
            </Grid>
          </FormControl>
        </Stack>
      </Card>
    </Stack>
  );
}

function TeamRedditAccounts() {
  const appContext = useApplicationContext();
  return (
    <Stack as="section" spacing="6">
      <HeadingGroup
        description="Connect accounts to schedule content. Go to Reddit.com and sign into the account that you want to link, then return to this page to link the account."
        size="xs"
        title="Reddit Accounts"
      />
      <RedditAccountsTable
        accounts={appContext.context.reddit.accounts}
        readOnly={false}
      />
    </Stack>
  );
}

function TeamSubscription() {
  return (
    <Stack as="section" spacing="6">
      <HeadingGroup description="..." size="xs" title="Team Subscription" />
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
  const { showModal } = useActionModal();

  async function getUsers1() {
    const [success, users] = await getUsers(props.team.id);
    if (success) {
      setUsers(users);
    }
  }

  React.useEffect(() => {
    getUsers1();
  }, []);

  function buildColumns(): Column<User>[] {
    return [
      {
        header: "User",
        transformer: (user) => (
          <HStack spacing="3">
            <Avatar boxSize="10" name={user.email} src={user.image} />
            {user.confirmed && (
              <Box>
                <Text fontWeight="medium">{user.name}</Text>
                <Text color="muted">{user.email}</Text>
              </Box>
            )}
            {!user.confirmed && (
              <Box>
                <Text fontWeight="medium">{user.email}</Text>
                <Text as="i" color="muted">
                  Pending Invite
                </Text>
              </Box>
            )}
          </HStack>
        ),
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
          const nameAndEmail =
            user.name === "" ? user.email : `${user.name} (${user.email})`;
          return (
            <Menu>
              <MenuButton
                aria-label="Options"
                as={IconButton}
                icon={<FiMenu />}
                variant="outline"
              />
              <MenuList>
                {user.role === "member" && (
                  <MenuItem
                    onClick={() =>
                      showModal({
                        title: "Promote user to administrator?",
                        actionButtonText: `Promote "${name}"`,
                        children: (
                          <>
                            <Text as="b">{nameAndEmail}</Text> will be
                            immediately promoted to an administrator of team{" "}
                            <Text as="b">{props.team.name}</Text>.
                          </>
                        ),
                        action: async (close, setLoading) => {
                          setLoading(true);
                          const [success, response] = await promoteUser(
                            user.id,
                            props.team.id,
                          );
                          if (success) {
                            await getUsers1();
                            close();
                            showNotification(
                              {
                                title: "User Successfully Promoted",
                                description: `User "${name}" is now an administrator.`,
                                type: NotificationType.Success,
                                hasClose: true,
                              },
                              toast,
                            );
                          } else {
                            showErrorNotification(
                              toast,
                              "Failed to promote user to administrator.",
                              response,
                            );
                          }
                          setLoading(false);
                        },
                      })
                    }
                  >
                    Promote to admin
                  </MenuItem>
                )}
                {user.role === "administrator" && (
                  <MenuItem
                    onClick={() =>
                      showModal({
                        title: "Demote user to member?",
                        actionButtonText: `Demote "${name}"`,
                        children: (
                          <>
                            Administrator privileges will be immediately revoked
                            from <Text as="b">{nameAndEmail}</Text> for{" "}
                            <Text as="b">{props.team.name}</Text>.
                          </>
                        ),
                        action: async (close, setLoading) => {
                          setLoading(true);
                          const [success, response] = await demoteUser(
                            user.id,
                            props.team.id,
                          );
                          if (success) {
                            await getUsers1();
                            close();
                            showNotification(
                              {
                                title: "User Successfully Demoted",
                                description: `User "${name}" is no longer an administrator.`,
                                type: NotificationType.Success,
                                hasClose: true,
                              },
                              toast,
                            );
                          } else {
                            showErrorNotification(
                              toast,
                              "Failed to promote user to administrator.",
                              response,
                            );
                          }
                          setLoading(false);
                        },
                      })
                    }
                  >
                    Revoke admin privileges
                  </MenuItem>
                )}
                <MenuItem
                  onClick={async () => {
                    const [success, response] = await deleteUsersFromTeam(
                      props.team.id,
                      [user.email],
                    );
                    if (success) {
                      showNotification(
                        {
                          title: "User removed.",
                          description: `Removed user "${name}" successfully.`,
                          type: NotificationType.Success,
                          hasClose: true,
                        },
                        toast,
                      );
                      await getUsers1();
                    } else {
                      showErrorNotification(
                        toast,
                        "User not removed",
                        response,
                      );
                    }
                  }}
                >
                  {user.confirmed === true
                    ? "Remove user from team"
                    : "Revoke invite"}
                </MenuItem>
                {/* TODO (PD-10): "Resend Invite" option */}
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
        <HeadingGroup size="xs" title="Team Members" />
        <Box
          bg="bg-surface"
          borderRadius={useBreakpointValue(
            { base: "none", md: "lg" },
            { ssr: false },
          )}
          boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
        >
          <Stack spacing="5">
            <Box overflowX="auto">
              <RpTable
                columns={buildColumns()}
                keyGetter={(row) => row.id}
                loadingRowCount={3}
                rows={users}
              />
            </Box>
            <Box pb="5" px={{ base: "4", md: "6" }}>
              <HStack justify="space-between" spacing="3">
                <ButtonGroup
                  justifyContent="space-between"
                  spacing="3"
                  variant="secondary"
                  width={{ base: "full", md: "auto" }}
                >
                  <Button
                    leftIcon={<BsPlusLg />}
                    onClick={() => disclosure.onOpen()}
                    size="sm"
                    variant="solid"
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
        isOpen={disclosure.isOpen}
        onClose={disclosure.onClose}
        onSuccess={async () => await getUsers1()}
        team={props.team}
      />
    </>
  );
}

interface InviteUserDialogProps {
  team: Team;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

function InviteUserDialog(props: InviteUserDialogProps) {
  const formik = useFormik({
    initialValues: emptyTeamState,
    validationSchema: InviteSchema,
    onSubmit: async (values) => {},
    validateOnMount: true,
  });

  const [isLoading, setIsLoading] = React.useState(false);
  const [emails, setEmails] = React.useState<string[]>([]);
  const context = getActiveContextId();
  const initialFocusRef = React.useRef(null);
  const toast = useToast();
  const reloadApplicationState = useReloadApplicationState();

  function updateEmails() {
    const email = formik.values.email.toLocaleLowerCase();
    if (emails.includes(email)) {
      return;
    }
    setEmails([...emails, formik.values.email.toLocaleLowerCase()]);
    formik.setFieldValue("email", "");
  }

  return (
    <DialogBox
      cancelButtonProps={{ isDisabled: isLoading }}
      closeButtonProps={{ isDisabled: isLoading }}
      isOpen={props.isOpen}
      modalProps={{
        initialFocusRef,
        closeOnEsc: !isLoading,
        closeOnOverlayClick: !isLoading,
      }}
      okButtonAction={async () => {
        if (!context) {
          return;
        }
        setIsLoading(true);
        const [succeeded, response] = await inviteUsers(
          emails,
          props.team.id,
          context,
        );
        setIsLoading(false);
        if (succeeded) {
          showNotification(
            {
              title: "Invites sent!",
              description: "Invited users successfully.",
              type: NotificationType.Success,
              hasClose: true,
            },
            toast,
          );
          await reloadApplicationState();
          formik.resetForm();
          setEmails([]);
          props.onSuccess();
          props.onClose();
        } else {
          showErrorNotification(toast, "Could not invite users", response);
        }
      }}
      okButtonProps={{ isDisabled: emails.length === 0, isLoading }}
      onClose={() => {
        props.onClose();
        setEmails([]);
        formik.resetForm();
      }}
      title={`Invite users to "${props.team.name}"`}
    >
      <Stack spacing={4}>
        <FormControl
          isInvalid={
            formik.touched.email === true &&
            formik.values.email !== "" &&
            formik.errors.email !== undefined
          }
        >
          <FormLabel userSelect="none">Invitee Email Address</FormLabel>
          <HStack>
            <Input
              autoComplete="off"
              isDisabled={isLoading}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  updateEmails();
                }
              }}
              ref={initialFocusRef}
              {...formik.getFieldProps("email")}
            />
            <IconButton
              aria-label="add email"
              icon={<FiPlus />}
              isDisabled={!formik.isValid}
              onClick={updateEmails}
            />
          </HStack>
          <FormErrorMessage>
            {formik.values.email !== "" && formik.errors.email}
          </FormErrorMessage>
        </FormControl>
        <Flex direction="row" wrap="wrap">
          {emails.map((currentEmail) => (
            <Tag key={currentEmail} m={1}>
              <TagLabel whiteSpace="nowrap">{currentEmail}</TagLabel>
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
  );
}

export const InviteSchema = Yup.object().shape({
  email: Yup.string().email().required(),
});

export interface InviteState extends Yup.InferType<typeof InviteSchema> {}

const emptyTeamState: InviteState = {
  email: "",
} as const;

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
    onClick: () => {},
    implemented: false,
  },
];

export function TeamDangerZone() {
  return (
    <Stack as="section" spacing="6">
      <HeadingGroup
        description="Irreversible and destructive actions"
        size="xs"
        title="Danger Zone"
      />
      <Card>
        <ActionOptionStack actions={dangerZoneOptions} />
      </Card>
    </Stack>
  );
}
