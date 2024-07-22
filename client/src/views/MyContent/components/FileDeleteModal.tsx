import { Center, Spinner, Stack, Text, useToast } from "@chakra-ui/react";
import React from "react";
import {
  CheckFilePostDependenciesResponse,
  ContentFile,
  checkFilePostDependencies,
  deleteFiles,
} from "@/api/content";
import { ManagableDialogProps } from "@/components/ActionDialog";
import DialogBox from "@/components/DialogBox";
import {
  NotificationType,
  showNotification,
  showErrorNotification,
} from "@/context/NotificationContext";
import { truncateStringWithEllipsis } from "@/utilities/string";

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
    // TODO: Reload file context (stats)
    setLoading(true);
    const [success, response] = await deleteFiles([props.file.id]);
    if (success) {
      showNotification(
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
      showErrorNotification(toast, "Failed to delete file", response);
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
        isOpen={props.isOpen}
        okButtonAction={props.onClose}
        okButtonTitle="Close"
        onClose={props.onClose}
        onCloseComplete={props.onCloseComplete}
        shouldRemoveCancel
        title="Confirm Delete"
      >
        <Stack spacing={3}>
          <Text>
            Cannot delete file{" "}
            <Text
              as="span"
              fontWeight="semibold"
            >{`${props.file.filename}`}</Text>{" "}
            because it&apos;s used in {postCount} upcoming scheduled post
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
      awaiting={loading}
      cancelButtonProps={{
        isDisabled: dependencyCheckResult === undefined,
      }}
      cancelButtonTitle="Keep File"
      isOpen={props.isOpen}
      modalProps={{ initialFocusRef }}
      okButtonAction={deleteFile}
      okButtonProps={{
        colorScheme: "red",
        isDisabled: dependencyCheckResult === undefined,
      }}
      okButtonTitle="Delete File"
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      title="Confirm Delete"
    >
      <Stack>
        {dependencyCheckResult === undefined && (
          <Center>
            <Spinner size="md" />
          </Center>
        )}
        {dependencyCheckResult !== undefined && (
          <Text>
            Delete file{" "}
            <Text
              as="span"
              fontWeight="semibold"
            >{`${props.file.filename}`}</Text>
            ?
          </Text>
        )}
      </Stack>
    </DialogBox>
  );
}
