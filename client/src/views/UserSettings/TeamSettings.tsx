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
import { FiTrash2 } from "react-icons/fi";
import RPTable, { Column } from "../../components/RPTable";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import {
  reloadUserInfo,
  Team,
  useUserInfo,
} from "../../context/UserInfoContext";
import { runPostRequest } from "../../utils";
import { HeadingGroup } from "./HeadingGroup";
import { DateTime } from "luxon";
import ConfirmDialog from "../../components/ConfirmDialog";
import * as Yup from "yup";
import { useFormik } from "formik";
import DialogBox from "../../components/DialogBox";

export const TeamSettings = (props: StackProps) => {
  return (
    <Stack as="section" spacing="6" {...props}>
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
  const [selectedAccount, setSelectedAccount] = React.useState("");
  const [isDeleting, setIsDeleting] = React.useState(false);

  const userData = useUserInfo();
  const timezone = userData.state.userInfo.settings?.timezone ?? undefined;

  const toast = useToast();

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
                  setSelectedAccount(accountName);
                }, timezone)}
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
        title="Delete Reddit account connection?"
        description={
          <>
            <Text
              mb={2}
            >{`The connection to Reddit account "${selectedAccount}" will be deleted. All content currently scheduled for this account will fail to post unless they are assigned a new account before the scheduled post date.`}</Text>
            <Text mb={2}>This account may be reconnected later.</Text>
          </>
        }
        actionName={`Delete "${selectedAccount}"`}
        isOpen={isDeleteDialogOpen}
        okAction={() => {
          setIsDeleting(true);
          setSelectedAccount("");
        }}
        cancelAction={() => {
          setIsDeleteDialogOpen(false);
          setSelectedAccount("");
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

async function addTeam(body: any, toast: ReturnType<typeof useToast>) {
  const response = await runPostRequest(
    `https://api.${SERVICE_URL}/v1/team`,
    body
  );
  if (response.status === 200) {
    window.location = response.body["redirect_uri"];
  } else {
    generateNotification(
      {
        title: "Could not create a new team",
        description: response.body["error"],
        type: NotificationType.Error,
        hasClose: true,
      },
      toast
    );
    // alert("Request failed:");
  }
}

function buildColumns(
  onClickDelete: (account: string) => void,
  timezone: string | undefined
): Column<Team>[] {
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
      transformer: (account) => {
        return <HStack spacing="1"></HStack>;
      },
    },
  ];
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
    onSubmit: async (values) => console.log(values),
    validateOnMount: true,
  });

  const [isLoading, setIsLoading] = React.useState(false);
  const initialFocusRef = React.useRef(null);
  const toast = useToast();
  return (
    <>
      <DialogBox
        okButtonAction={async () => {
          setIsLoading(true);
          await addTeam(formik.values, toast);
          setIsLoading(false);
        }}
        title="Create a New Team"
        isOpen={props.isOpen}
        onClose={props.onClose}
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
