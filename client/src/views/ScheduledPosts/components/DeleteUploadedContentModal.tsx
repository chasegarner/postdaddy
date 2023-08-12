import React from "react";
import { PostContentUploadData } from "../../../model/posts";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import DialogBox from "../../../components/DialogBox";
import { Center, Link, Spinner, Stack, Text, useToast } from "@chakra-ui/react";
import {
  GetUploadedContentDataResponse,
  deleteUploadedContent,
  getUploadedContentData,
} from "../../../api/uploads";
import { ThirdPartyUploadProvider } from "../../../model/app-context";
import {
  NotificationType,
  generateNotification,
  showApiError,
} from "../../../context/NotificationContext";

interface OwnProps {
  postId: string;
  uploadInfo: PostContentUploadData;
}

type Props = ManagableDialogProps & OwnProps;

export function DeletedUploadedContentModal(props: Props) {
  const { postId, uploadInfo, isOpen, onClose, onCloseComplete } = props;
  const toast = useToast();

  const [uploadData, setUploadData] = React.useState<
    GetUploadedContentDataResponse | "error" | undefined
  >();

  const [deleting, setDeleting] = React.useState(false);

  React.useEffect(() => {
    loadModal();
  }, []);

  const loadModal = async () => {
    const [success, response] = await getUploadedContentData(
      uploadInfo.provider,
      uploadInfo.url,
      postId,
      uploadInfo.username,
    );

    if (success) {
      setUploadData(response);
    } else {
      setUploadData("error");
    }
  };

  const deleteUpload = async () => {
    setDeleting(true);

    const [success, response] = await deleteUploadedContent(
      uploadInfo.provider,
      uploadInfo.url,
      postId,
      uploadInfo.username,
    );

    if (success) {
      onClose();
      generateNotification(
        {
          title: "Upload Deleted",
          description: `Uploaded file ${uploadInfo.url} was deleted from ${
            thirdPartyUploadserviceNameToUserVisibleName[uploadInfo.provider]
          }.`,
          hasClose: true,
          type: NotificationType.Success,
        },
        toast,
      );
    } else {
      showApiError(toast, "Upload Delete Failed", response);
    }

    setDeleting(false);
  };

  const fileAlreadyDeleted =
    uploadData !== undefined &&
    uploadData !== "error" &&
    uploadData.info.deleted === true;

  if (fileAlreadyDeleted) {
    return (
      <DialogBox
        title="File Deleted"
        isOpen={isOpen}
        onClose={onClose}
        onCloseComplete={onCloseComplete}
        okButtonTitle="Close"
        okButtonAction={onClose}
        shouldRemoveCancel={true}
      >
        <Stack spacing={3}>
          <Text>
            The uploaded file has already been deleted from{" "}
            {thirdPartyUploadserviceNameToUserVisibleName[uploadInfo.provider]}.
          </Text>
        </Stack>
      </DialogBox>
    );
  }

  if (uploadData === "error") {
    return (
      <DialogBox
        title="Delete Uploaded File"
        isOpen={isOpen}
        onClose={onClose}
        onCloseComplete={onCloseComplete}
        okButtonTitle="Close"
        okButtonAction={onClose}
        shouldRemoveCancel={true}
      >
        <Stack spacing={3}>
          <Text>
            Could not retrieve information for{" "}
            {thirdPartyUploadserviceNameToUserVisibleName[uploadInfo.provider]}{" "}
            upload{" "}
            <Link isExternal href={uploadInfo.url}>
              {uploadInfo.url}
            </Link>{" "}
            at this time.
          </Text>
          <Text>Please try again later.</Text>
        </Stack>
      </DialogBox>
    );
  }

  return (
    <DialogBox
      title="Delete Uploaded File"
      isOpen={isOpen}
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      okButtonTitle="Delete Uploaded File"
      okButtonAction={async () => {
        await deleteUpload();
      }}
      okButtonProps={{
        isDisabled: uploadData === undefined,
        colorScheme: "red",
      }}
      cancelButtonTitle="Keep File"
      cancelButtonProps={{
        isDisabled: uploadData === undefined,
      }}
      awaiting={deleting}
    >
      <Stack spacing={3}>
        {uploadData === undefined && (
          <Center>
            <Spinner size={"md"} />
          </Center>
        )}
        {uploadData !== undefined && uploadData.info && (
          <>
            <Text>
              The uploaded file (
              <Link isExternal href={uploadInfo.url}>
                {uploadInfo.url}
              </Link>
              ) will be deleted from{" "}
              {
                thirdPartyUploadserviceNameToUserVisibleName[
                  uploadInfo.provider
                ]
              }
              .
            </Text>
            {uploadData.info.linked_post_count > 1 && (
              <Text>
                This uploaded file is linked to{" "}
                {uploadData.info.linked_post_count} posts. Deleting this file
                will break the link for all posts that use this URL.
              </Text>
            )}
            <Text>This change cannot be reversed.</Text>
            <Text>
              Delete file from{" "}
              {
                thirdPartyUploadserviceNameToUserVisibleName[
                  uploadInfo.provider
                ]
              }
              ?
            </Text>
          </>
        )}
      </Stack>
    </DialogBox>
  );
}

export const thirdPartyUploadserviceNameToUserVisibleName: Record<
  ThirdPartyUploadProvider,
  string
> = {
  imgur: "Imgur",
  redgifs: "RedGIFs",
  imgvault: "imgvau.lt",
} as const;
