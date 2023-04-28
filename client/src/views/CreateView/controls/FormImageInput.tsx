import {
  Button,
  FormControl,
  FormLabel,
  HStack,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { ContentFile } from "../../../api/content";
import { useActionModal } from "../../../components/ActionDialog";
import {
  ContentPreview,
  ContentType,
} from "../../../components/ContentPreview";
import { showApiError } from "../../../context/NotificationContext";
import { ChooseFileModal } from "../components/ChooseFileModal";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
}

export function FormImageInput(props: Props) {
  const toast = useToast();
  const { pushModal } = useActionModal();
  const [selectedFile, setSelectedFile] = React.useState<
    ContentFile | undefined
  >();
  return (
    <FormControl>
      <FormLabel htmlFor="link">Media Upload</FormLabel>
      {props.formik.values.fileId !== "" && selectedFile !== undefined && (
        <HStack>
          <ContentPreview
            initialContentType={ContentType.Image}
            content={selectedFile.url}
            nsfw={selectedFile.classification !== "sfw"}
          />
          <Button
            onClick={() => {
              props.formik.setFieldValue("fileId", "");
              setSelectedFile(undefined);
            }}
          >
            Clear Selection
          </Button>
        </HStack>
      )}
      {props.formik.values.fileId === "" && (
        <Button
          onClick={() =>
            pushModal(ChooseFileModal, {
              onSelect: (file, uuid) => {
                props.formik.setFieldValue("fileId", uuid);
                setSelectedFile(file);
              },
              onUploadFailure: (error) => {
                showApiError(toast, "Failed to upload file", error);
              },
            })
          }
        >
          Upload or Select Media
        </Button>
      )}
    </FormControl>
  );
}
