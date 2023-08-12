import { Center, Spinner, Stack, Text, useToast } from "@chakra-ui/react";
import React from "react";
import {
  CheckFilePostDependenciesResponse,
  ContentFile,
  checkFilePostDependencies,
  deleteFiles,
} from "../../../api/content";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import DialogBox from "../../../components/DialogBox";
import {
  NotificationType,
  generateNotification,
  showApiError,
} from "../../../context/NotificationContext";
import { truncateStringWithEllipsis } from "../../../utils";

interface OwnProps {
  file: ContentFile;
  onDelete: () => void;
}

type Props = ManagableDialogProps & OwnProps;

export function FileDeleteModal(props: Props) {
  const toast = useToast();

  const [dependencyCheckResult, setDependencyCheckResult] = React.useState<
    CheckFilePostDependenciesResponse | "error" | undefined
  >();

  const [loading, setLoading] = React.useState(false);
  const initialFocusRef = React.useRef<any>();

  async function checkFilesForDependencies() {
    const [success, response] = await checkFilePostDependencies([
      props.file.id,
    ]);

    if (success) {
      setDependencyCheckResult(response);
    } else {
      setDependencyCheckResult("error");
    }
  }

  async function deleteFile() {
    setLoading(true);
    const [success, response] = await deleteFiles([props.file.id]);
    if (success) {
      generateNotification(
        {
          title: "File Deleted",
          description: `File "${truncateStringWithEllipsis(
            props.file.filename,
            28,
          )}" was deleted successfully.`,
          type: NotificationType.Success,
          hasClose: true,
        },
        toast,
      );
      props.onDelete();
    } else {
      showApiError(toast, "Failed to delete file", response);
    }
    setLoading(false);
    props.onClose();
  }

  React.useEffect(() => {
    checkFilesForDependencies();
  }, []);

  if (
    dependencyCheckResult !== "error" &&
    dependencyCheckResult !== undefined &&
    dependencyCheckResult.unsafe.length > 0
  ) {
    const postCount = dependencyCheckResult.unsafe.length;
    return (
      <DialogBox
        title="Confirm Delete"
        isOpen={props.isOpen}
        onClose={props.onClose}
        onCloseComplete={props.onCloseComplete}
        okButtonTitle="Close"
        okButtonAction={props.onClose}
        shouldRemoveCancel={true}
      >
        <Stack spacing={3}>
          <Text>
            Cannot delete file{" "}
            <Text
              as="span"
              fontWeight={"semibold"}
            >{`${props.file.filename}`}</Text>{" "}
            because it's used in {postCount} upcoming scheduled post
            {postCount === 1 ? "" : "s"}.
          </Text>
          <Text>
            To delete this file, delete all scheduled posts that use this file,
            or wait until all of the posts are submitted to Reddit.
          </Text>
        </Stack>
      </DialogBox>
    );
  }

  return (
    <DialogBox
      title="Confirm Delete"
      isOpen={props.isOpen}
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      okButtonTitle="Delete File"
      okButtonAction={deleteFile}
      okButtonProps={{
        colorScheme: "red",
        isDisabled: dependencyCheckResult === undefined,
      }}
      cancelButtonTitle="Keep File"
      cancelButtonProps={{
        isDisabled: dependencyCheckResult === undefined,
      }}
      awaiting={loading}
      modalProps={{ initialFocusRef }}
    >
      <Stack>
        {dependencyCheckResult === undefined && (
          <Center>
            <Spinner size={"md"} />
          </Center>
        )}
        {dependencyCheckResult !== undefined && (
          <Text>
            Delete file{" "}
            <Text
              as="span"
              fontWeight={"semibold"}
            >{`${props.file.filename}`}</Text>
            ?
          </Text>
        )}
      </Stack>
    </DialogBox>
  );
}
