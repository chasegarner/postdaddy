import {
  Avatar,
  Badge,
  Box,
  Button,
  ButtonGroup,
  FormControl,
  FormErrorMessage,
  FormHelperText,
  FormLabel,
  HStack,
  IconButton,
  Input,
  Menu,
  MenuButton,
  MenuDivider,
  MenuItem,
  MenuList,
  Select,
  Skeleton,
  Stack,
  StackProps,
  Text,
  Textarea,
  Tooltip,
  useBreakpointValue,
  useColorModeValue,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import * as React from "react";
import { BsPlusLg } from "react-icons/bs";
import { FiCheck, FiTrash2, FiX } from "react-icons/fi";
import RPTable, { Column } from "../../components/RPTable";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../context/NotificationContext";
import {
  hasPendingInvites,
  reloadUserInfo,
  useUserInfo,
} from "../../context/UserInfoContext";
import { runDeleteRequest, runPostRequest, runPutRequest } from "../../utils";
import { HeadingGroup } from "./HeadingGroup";
import { DateTime } from "luxon";
import ConfirmDialog from "../../components/ConfirmDialog";
import * as Yup from "yup";
import { useFormik } from "formik";
import DialogBox from "../../components/DialogBox";
import request from "superagent";
import { ChevronDownIcon } from "@chakra-ui/icons";
import { attemptSwitchTeam, getActiveTeamId, unsetTeam } from "../../team";
import { useNavigate } from "react-router-dom";
import { Paths } from "../../routes";
import {
  addTeam,
  deleteTeam,
  leaveTeam,
  respondToInvite,
} from "../../api/team";
import { Invite, Team } from "../../model/app-context";

export const TeamSettings = (props: StackProps) => {
  const userInfo = useUserInfo();
  const hasInvites = hasPendingInvites(userInfo.state);
  return (
    <Stack as="section" spacing="6" {...props}>
      {hasInvites && (
        <>
          <HeadingGroup title="Invites" description={"..."} size={"xs"} />
          <InvitesTable />
        </>
      )}
      <HeadingGroup
        title="My Teams"
        description={"Teams I own or am a part of."}
        size={"xs"}
      />
      <TeamsTable />
    </Stack>
  );
};

const TeamsTable = () => {
  const disclosure = useDisclosure();
  const isMobile = useBreakpointValue({ base: true, md: false });
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false);
  const [selectedTeam, setSelectedTeam] = React.useState<Team | undefined>(
    undefined
  );
  const [isDeleting, setIsDeleting] = React.useState(false);

  const userData = useUserInfo();
  const timezone = userData.state.userInfo.settings?.timezone ?? undefined;

  const toast = useToast();
  const userInfo = useUserInfo();

  const navigate = useNavigate();

  function buildColumns(onClickDelete: (team: Team) => void): Column<Team>[] {
    return [
      {
        header: "Team",
        transformer: (team) => {
          return (
            <HStack spacing="3">
              <Box>
                <Text fontWeight="medium">{team.name}</Text>
                <Text color="muted">{team.description}</Text>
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
        transformer: (team) => {
          const isActiveTeam = getActiveTeamId() === team.id;
          return (
            <HStack spacing="1">
              <Menu>
                <MenuButton as={Button} rightIcon={<ChevronDownIcon />}>
                  Actions
                </MenuButton>
                <MenuList>
                  {!isActiveTeam && (
                    <MenuItem
                      onClick={() =>
                        attemptSwitchTeam(
                          team.id,
                          team.contexts[0]?.id,
                          userInfo
                        )
                      }
                    >
                      Switch to team
                    </MenuItem>
                  )}
                  {isActiveTeam && (
                    <MenuItem onClick={() => unsetTeam(userInfo)}>
                      Return to personal account
                    </MenuItem>
                  )}
                  <MenuDivider />
                  {team.role !== "member" && (
                    <MenuItem
                      onClick={async () => {
                        await attemptSwitchTeam(
                          team.id,
                          team.contexts[0]?.id,
                          userInfo
                        );
                        navigate(Paths.ManageTeam);
                      }}
                    >
                      Manage team
                    </MenuItem>
                  )}
                  {team.role !== "owner" && (
                    <MenuItem
                      onClick={async () => {
                        const [success, response] = await leaveTeam(team.id);
                        if (success) {
                          generateNotification(
                            {
                              title: "Left team.",
                              description: `Left team "${team.name}".`,
                              type: NotificationType.Success,
                              hasClose: true,
                            },
                            toast
                          );
                          if (getActiveTeamId() === team.id) {
                            unsetTeam(userInfo);
                          } else {
                            reloadUserInfo(userInfo.dispatch);
                          }
                        } else {
                          showApiError(
                            toast,
                            "Could not leave team.",
                            response
                          );
                        }
                      }}
                    >
                      Leave Team
                    </MenuItem>
                  )}
                  <MenuItem onClick={() => onClickDelete(team)}>
                    Delete team
                  </MenuItem>
                </MenuList>
              </Menu>
            </HStack>
          );
        },
      },
    ];
  }

  return (
    <>
      <Box
        bg="bg-surface"
        boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
        borderRadius={useBreakpointValue({ base: "none", md: "lg" })}
      >
        <Skeleton
          isLoaded={userData.state.currentPlan.redditAccounts !== undefined}
        >
          <Stack spacing="5">
            <Box overflowX="auto">
              <RPTable
                rows={userData.state.userInfo.teams}
                columns={buildColumns((accountName) => {
                  setIsDeleteDialogOpen(true);
                  setSelectedTeam(accountName);
                })}
                keyGetter={(row) => row.id}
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
                    onClick={() => disclosure.onOpen()}
                    size={"sm"}
                  >
                    Create a new team
                  </Button>
                </ButtonGroup>
              </HStack>
            </Box>
          </Stack>
        </Skeleton>
      </Box>
      {/* TODO: On a connection deletion, the user can have 3 options. Leave all scheduled posts as is, reassign posts to a different account, or delete all associated with the account. */}
      <ConfirmDialog
        title="Delete team?"
        description={
          <>
            <Text
              mb={2}
            >{`The team "${selectedTeam?.name}" and all of its scheduled posts, content, statistics, and history will all be deleted.`}</Text>
            <Text mb={2}>
              Your subscription for this team will NOT be canceled. You can
              cancel the subscription in Subscription Settings after you delete
              the team.
            </Text>
            <Text mb={2}>You cannot undo this. Continue?</Text>
          </>
        }
        actionName={`Delete "${selectedTeam?.name}"`}
        isOpen={isDeleteDialogOpen}
        // TODO: ConfirmDialog is designed poorly since it could potentially be opened when the state value is undefined.
        okAction={async () => {
          setIsDeleting(true);
          const [success, response] = await deleteTeam(selectedTeam!.id);
          setIsDeleting(false);
          if (success) {
            generateNotification(
              {
                title: "Team deleted successfully!",
                description: `Deleted team.`,
                type: NotificationType.Success,
                hasClose: true,
              },
              toast
            );
            setSelectedTeam(undefined);
            setIsDeleteDialogOpen(false);
            if (getActiveTeamId() === selectedTeam?.id) {
              unsetTeam(userInfo);
            } else {
              reloadUserInfo(userInfo.dispatch);
            }
          } else {
            showApiError(toast, "Could not delete team.", response);
          }
        }}
        cancelAction={() => {
          setIsDeleteDialogOpen(false);
          setSelectedTeam(undefined);
        }}
        awaiting={isDeleting}
      ></ConfirmDialog>
      <TeamInfoDialog
        initialValues={emptyTeamState}
        isOpen={disclosure.isOpen}
        onClose={disclosure.onClose}
      />
    </>
  );
};

interface TeamInfoDialogProps {
  initialValues: TeamState;
  isOpen: boolean;
  onClose: () => void;
}

function TeamInfoDialog(props: TeamInfoDialogProps) {
  const formik = useFormik({
    initialValues: props.initialValues,
    validationSchema: TeamSchema,
    onSubmit: async (values) => {},
    validateOnMount: true,
  });

  const [isLoading, setIsLoading] = React.useState(false);
  const initialFocusRef = React.useRef(null);
  const toast = useToast();
  const userInfo = useUserInfo();
  return (
    <>
      <DialogBox
        okButtonAction={async () => {
          setIsLoading(true);
          const [succeeded, response] = await addTeam(
            formik.values.name,
            formik.values.description ?? ""
          );
          setIsLoading(false);
          if (succeeded) {
            generateNotification(
              {
                title: "Team created successfully!",
                description: `Created team "${formik.values.name}".`,
                type: NotificationType.Success,
                hasClose: true,
              },
              toast
            );
            reloadUserInfo(userInfo.dispatch);
            formik.resetForm();
            props.onClose();
          } else {
            showApiError(toast, "Could not create a new team", response);
          }
        }}
        title="Create a New Team"
        isOpen={props.isOpen}
        onClose={() => {
          props.onClose();
          formik.resetForm();
        }}
        modalProps={{
          initialFocusRef: initialFocusRef,
          closeOnEsc: !isLoading,
          closeOnOverlayClick: !isLoading,
        }}
        okButtonProps={{ isDisabled: !formik.isValid, isLoading }}
        cancelButtonProps={{ isDisabled: isLoading }}
        closeButtonProps={{ isDisabled: isLoading }}
      >
        <Stack spacing={4}>
          <FormControl
            isInvalid={
              formik.touched.name === true && formik.errors.name !== undefined
            }
          >
            <FormLabel>Name</FormLabel>
            <Input
              isDisabled={isLoading}
              ref={initialFocusRef}
              {...formik.getFieldProps("name")}
            ></Input>
            <FormErrorMessage>{formik.errors.name}</FormErrorMessage>
          </FormControl>
          <FormControl
            isInvalid={
              formik.touched.description === true &&
              formik.errors.description !== undefined
            }
          >
            <FormLabel>Description</FormLabel>
            <Textarea
              isDisabled={isLoading}
              {...formik.getFieldProps("description")}
            ></Textarea>
            <FormErrorMessage>{formik.errors.description}</FormErrorMessage>
          </FormControl>
        </Stack>
      </DialogBox>
    </>
  );
}

export const TeamSchema = Yup.object().shape({
  name: Yup.string()
    .trim()
    .min(5, `Group names must be at least 5 characters long.`)
    .max(50, `Group names cannot be longer than 50 characters.`)
    .required("A team name is required."),
  description: Yup.string()
    .trim()
    .max(255, `Group descriptions can't be longer than 255 characters.`),
});

export interface TeamState extends Yup.InferType<typeof TeamSchema> {}

const emptyTeamState: TeamState = {
  name: "",
  description: "",
} as const;

const InvitesTable = () => {
  const disclosure = useDisclosure();
  const isMobile = useBreakpointValue({ base: true, md: false });
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false);
  const [selectedTeam, setSelectedTeam] = React.useState<Team | undefined>(
    undefined
  );
  const [isDeleting, setIsDeleting] = React.useState(false);

  const userData = useUserInfo();
  const use12Hour =
    userData.state.userInfo.settings?.use_24_hour_time === false;
  const timezone = userData.state.userInfo.settings?.timezone ?? undefined;

  const toast = useToast();
  const userInfo = useUserInfo();

  async function actOnInvite(team: Invite, choice: "accept" | "deny") {
    const [success, response] = await respondToInvite(team, choice);
    if (success) {
      generateNotification(
        {
          title: choice === "accept" ? "Invite Accepted!" : "Invite Ignored",
          description:
            choice === "accept"
              ? `You've been added to "${team.name}".`
              : `You ignored an invite from "${team.name}".`,
          type: NotificationType.Success,
          hasClose: true,
        },
        toast
      );
    } else {
      showApiError(toast, `Could not ${choice} invite.`, response);
    }
    reloadUserInfo(userInfo.dispatch);
  }

  function buildColumns2(): Column<Invite>[] {
    return [
      {
        header: "Team Name",
        transformer: (invite) => <Text fontWeight="medium">{invite.name}</Text>,
      },
      {
        header: "Invited By",
        transformer: (invite) => {
          return (
            <Text>
              {invite.requestor_name} ({invite.requestor_email})
            </Text>
          );
        },
      },
      {
        header: "Invited At",
        transformer: (invite) => {
          const date = invite.date_invited;
          const userLang = navigator.language;
          return DateTime.fromISO(date)
            .setZone(timezone)
            .setLocale(userLang)
            .toRelativeCalendar();
        },
      },
      {
        header: "",
        transformer: (invite) => {
          return (
            <ButtonGroup>
              <IconButton
                aria-label="Join team"
                variant="ghost"
                colorScheme="green"
                icon={<FiCheck />}
                onClick={async () => {
                  await actOnInvite(invite, "accept");
                  reloadUserInfo(userData.dispatch);
                }}
              />
              <IconButton
                aria-label="Delete invite"
                variant="ghost"
                colorScheme="red"
                icon={<FiX />}
                onClick={async () => {
                  await actOnInvite(invite, "deny");
                  reloadUserInfo(userData.dispatch);
                }}
              />
            </ButtonGroup>
          );
        },
      },
    ];
  }

  return (
    <>
      <Box
        bg="bg-surface"
        boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
        borderRadius={useBreakpointValue({ base: "none", md: "lg" })}
      >
        <Skeleton
          isLoaded={userData.state.currentPlan.redditAccounts !== undefined}
        >
          <Stack spacing="5">
            <Box overflowX="auto">
              <RPTable
                rows={userData.state.userInfo.invites}
                columns={buildColumns2()}
                keyGetter={(row) => row.id}
                loadingRowCount={3}
              ></RPTable>
            </Box>
          </Stack>
        </Skeleton>
      </Box>
      <TeamInfoDialog
        initialValues={emptyTeamState}
        isOpen={disclosure.isOpen}
        onClose={disclosure.onClose}
      />
    </>
  );
};
