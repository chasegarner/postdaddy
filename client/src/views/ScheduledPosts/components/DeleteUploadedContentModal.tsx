import React from "react";
import { PostContentUploadData } from "../../../model/posts";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import DialogBox from "../../../components/DialogBox";
import { Stack, Text } from "@chakra-ui/react";
import {
  GetUploadedContentDataResponse,
  getUploadedContentData,
} from "../../../api/uploads";

interface OwnProps {
  uploadInfo: PostContentUploadData;
}

type Props = ManagableDialogProps & OwnProps;

export function DeletedUploadContentModal(props: Props) {
  const { uploadInfo, isOpen, onClose, onCloseComplete } = props;

  const [uploadData, setUploadData] = React.useState<
    GetUploadedContentDataResponse | "error" | undefined
  >();

  React.useEffect(() => {
    loadModal();
  }, []);

  const loadModal = async () => {
    const [success, response] = await getUploadedContentData(
      uploadInfo.provider,
      uploadInfo.url,
      uploadInfo.username
    );

    if (success) {
      setUploadData(response);
    } else {
      setUploadData("error");
    }
  };

  return (
    <DialogBox
      title="Delete "
      isOpen={isOpen}
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      okButtonTitle="Close"
      okButtonAction={() => {}}
    >
      <Stack>
        {uploadData !== undefined &&
          uploadData !== "error" &&
          uploadData.info && (
            <Text>
              {uploadData.info.deleted} {uploadData.info.linked_post_count}
            </Text>
          )}
      </Stack>
    </DialogBox>
  );
}
