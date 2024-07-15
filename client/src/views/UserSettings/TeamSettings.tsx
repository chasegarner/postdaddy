import {
  Box,
  Button,
  ButtonGroup,
  FormControl,
  FormErrorMessage,
  FormLabel,
  HStack,
  IconButton,
  Input,
  Menu,
  MenuButton,
  MenuDivider,
  MenuItem,
  MenuList,
  Skeleton,
  Stack,
  StackProps,
  Text,
  Textarea,
  useBreakpointValue,
  useColorModeValue,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import * as React from "react";
import { BsPlusLg } from "react-icons/bs";
import { FiCheck, FiX } from "react-icons/fi";
import RpTable, { Column } from "../../components/BaseTable";
import {
  showNotification,
  NotificationType,
  showErrorNotification,
} from "../../context/NotificationContext";
import {
  hasPendingInvites,
  useApplicationContext,
  useDatePreferences,
  useReloadApplicationState,
} from "../../context/UserInfoContext";
import { HeadingGroup } from "./HeadingGroup";
import { DateTime } from "luxon";
import * as Yup from "yup";
import { useFormik } from "formik";
import DialogBox from "../../components/DialogBox";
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
import { useActionModal } from "../../components/ActionDialog";

export function TeamSettings(props: StackProps) {
  const appContext = useApplicationContext();
  const hasInvites = hasPendingInvites(appContext);
  return (
    <Stack as="section" spacing="6" {...props}>
      {hasInvites && (
        <>
          <HeadingGroup description="..." size="xs" title="Invites" />
          <InvitesTable />
        </>
      )}
      <HeadingGroup
        description="Teams I own or am a part of."
        size="xs"
        title="My Teams"
      />
      <TeamsTable />
    </Stack>
  );
}

function TeamsTable() {
  const disclosure = useDisclosure();

  const appContext = useApplicationContext();
  const reloadApplicationState = useReloadApplicationState();

  const toast = useToast();

  const { showModal } = useActionModal();

  const navigate = useNavigate();

  const columns: Column<Team>[] = [
    {
      header: "Team",
      transformer: (team) => (
        <HStack spacing="3">
          <Box>
            <Text fontWeight="medium">{team.name}</Text>
            <Text color="muted">{team.description}</Text>
          </Box>
        </HStack>
      ),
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
                        reloadApplicationState,
                      )
                    }
                  >
                    Switch to team
                  </MenuItem>
                )}
                {isActiveTeam && (
                  <MenuItem onClick={() => unsetTeam(reloadApplicationState)}>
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
                        reloadApplicationState,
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
                        showNotification(
                          {
                            title: "Left team.",
                            description: `Left team "${team.name}".`,
                            type: NotificationType.Success,
                            hasClose: true,
                          },
                          toast,
                        );
                        if (getActiveTeamId() === team.id) {
                          unsetTeam(reloadApplicationState);
                        } else {
                          await reloadApplicationState();
                        }
                      } else {
                        showErrorNotification(
                          toast,
                          "Could not leave team.",
                          response,
                        );
                      }
                    }}
                  >
                    Leave Team
                  </MenuItem>
                )}
                <MenuItem onClick={() => showDeletionModal(team)}>
                  Delete team
                </MenuItem>
              </MenuList>
            </Menu>
          </HStack>
        );
      },
    },
  ];

  /* TODO (PD-10): On a connection deletion, the user can have 3 options. Leave all scheduled posts as is, reassign posts to a different account, or delete all associated with the account. */
  function showDeletionModal(team: Team) {
    showModal({
      title: "Delete Team?",
      children: (
        <>
          <Text
            mb={2}
          >{`The team "${team.name}" and all of its scheduled posts, content, statistics, and history will all be deleted.`}</Text>
          <Text mb={2}>
            Your subscription for this team will NOT be canceled. You can cancel
            the subscription in Subscription Settings after you delete the team.
          </Text>
          <Text mb={2}>You cannot undo this. Continue?</Text>
        </>
      ),
      action: async (close, setLoading) => {
        setLoading(true);
        const [success, response] = await deleteTeam(team.id);
        setLoading(false);
        if (success) {
          close();
          showNotification(
            {
              title: "Team deleted successfully!",
              description: `Deleted team "${team.name}".`,
              type: NotificationType.Success,
              hasClose: true,
            },
            toast,
          );
          if (getActiveTeamId() === team.id) {
            unsetTeam(reloadApplicationState);
          } else {
            await reloadApplicationState();
          }
        } else {
          showErrorNotification(toast, "Could not delete team.", response);
        }
      },
      actionButtonText: `Delete "${team.name}"`,
      actionButtonProps: { colorScheme: "red" },
    });
  }

  return (
    <>
      <Box
        bg="bg-surface"
        borderRadius={useBreakpointValue(
          { base: "none", md: "lg" },
          { ssr: false },
        )}
        boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
      >
        <Skeleton isLoaded={appContext.context.reddit.accounts !== undefined}>
          <Stack spacing="5">
            <Box overflowX="auto">
              <RpTable
                columns={columns}
                keyGetter={(row) => row.id}
                loadingRowCount={3}
                rows={appContext.user.teams}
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
                    Create a new team
                  </Button>
                </ButtonGroup>
              </HStack>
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
}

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

  const reloadApplicationState = useReloadApplicationState();

  const [isLoading, setIsLoading] = React.useState(false);
  const initialFocusRef = React.useRef(null);
  const toast = useToast();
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
        setIsLoading(true);
        const [succeeded, response] = await addTeam(
          formik.values.name,
          formik.values.description ?? "",
        );
        setIsLoading(false);
        if (succeeded) {
          showNotification(
            {
              title: "Team created successfully!",
              description: `Created team "${formik.values.name}".`,
              type: NotificationType.Success,
              hasClose: true,
            },
            toast,
          );
          await reloadApplicationState();
          formik.resetForm();
          props.onClose();
        } else {
          showErrorNotification(toast, "Could not create a new team", response);
        }
      }}
      okButtonProps={{ isDisabled: !formik.isValid, isLoading }}
      onClose={() => {
        props.onClose();
        formik.resetForm();
      }}
      title="Create a New Team"
    >
      <Stack spacing={4}>
        <FormControl
          isInvalid={
            formik.touched.name === true && formik.errors.name !== undefined
          }
        >
          <FormLabel userSelect="none">Name</FormLabel>
          <Input
            isDisabled={isLoading}
            ref={initialFocusRef}
            {...formik.getFieldProps("name")}
          />
          <FormErrorMessage>{formik.errors.name}</FormErrorMessage>
        </FormControl>
        <FormControl
          isInvalid={
            formik.touched.description === true &&
            formik.errors.description !== undefined
          }
        >
          <FormLabel userSelect="none">Description</FormLabel>
          <Textarea
            isDisabled={isLoading}
            {...formik.getFieldProps("description")}
          />
          <FormErrorMessage>{formik.errors.description}</FormErrorMessage>
        </FormControl>
      </Stack>
    </DialogBox>
  );
}

export const TeamSchema = Yup.object().shape({
  name: Yup.string()
    .trim()
    .min(5, "Group names must be at least 5 characters long.")
    .max(50, "Group names cannot be longer than 50 characters.")
    .required("A team name is required."),
  description: Yup.string()
    .trim()
    .max(255, "Group descriptions can't be longer than 255 characters."),
});

export interface TeamState extends Yup.InferType<typeof TeamSchema> {}

const emptyTeamState: TeamState = {
  name: "",
  description: "",
} as const;

function InvitesTable() {
  const disclosure = useDisclosure();

  const appContext = useApplicationContext();
  const reloadApplicationState = useReloadApplicationState();
  const { timezone } = useDatePreferences();

  const toast = useToast();

  async function actOnInvite(team: Invite, choice: "accept" | "deny") {
    const [success, response] = await respondToInvite(team, choice);
    if (success) {
      showNotification(
        {
          title: choice === "accept" ? "Invite Accepted!" : "Invite Ignored",
          description:
            choice === "accept"
              ? `You've been added to "${team.name}".`
              : `You ignored an invite from "${team.name}".`,
          type: NotificationType.Success,
          hasClose: true,
        },
        toast,
      );
    } else {
      showErrorNotification(toast, `Could not ${choice} invite.`, response);
    }
    await reloadApplicationState();
  }

  function buildColumns2(): Column<Invite>[] {
    return [
      {
        header: "Team Name",
        transformer: (invite) => <Text fontWeight="medium">{invite.name}</Text>,
      },
      {
        header: "Invited By",
        transformer: (invite) => (
          <Text>
            {invite.requestor_name} ({invite.requestor_email})
          </Text>
        ),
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
        transformer: (invite) => (
          <ButtonGroup>
            <IconButton
              aria-label="Join team"
              colorScheme="green"
              icon={<FiCheck />}
              onClick={async () => {
                await actOnInvite(invite, "accept");
                await reloadApplicationState();
              }}
              variant="ghost"
            />
            <IconButton
              aria-label="Delete invite"
              colorScheme="red"
              icon={<FiX />}
              onClick={async () => {
                await actOnInvite(invite, "deny");
                await reloadApplicationState();
              }}
              variant="ghost"
            />
          </ButtonGroup>
        ),
      },
    ];
  }

  return (
    <>
      <Box
        bg="bg-surface"
        borderRadius={useBreakpointValue(
          { base: "none", md: "lg" },
          { ssr: false },
        )}
        boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
      >
        <Skeleton isLoaded={appContext.context.reddit.accounts !== undefined}>
          <Stack spacing="5">
            <Box overflowX="auto">
              <RpTable
                columns={buildColumns2()}
                keyGetter={(row) => row.id}
                loadingRowCount={3}
                rows={appContext.user.invites}
              />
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
}
