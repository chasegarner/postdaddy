import {
  Button,
  FormControl,
  FormErrorMessage,
  FormLabel,
  HStack,
  Spinner,
  Text,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { ContentFile, getContentFile } from "../../../api/content";
import { useActionModal } from "../../../components/ActionDialog";
import {
  ContentPreview,
  ContentType,
  typeToContentType,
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
    ContentFile | "unknown" | undefined
  >();

  const loadFile = async (fileId: string) => {
    const [success, response] = await getContentFile(fileId);

    if (success) {
      setSelectedFile(response.file);
    } else {
      setSelectedFile("unknown");
    }
  };

  React.useEffect(() => {
    const selectedFileId = props.formik.values.fileId;
    if (selectedFileId !== undefined && selectedFileId.trim() !== "") {
      loadFile(selectedFileId);
    }
  }, []);

  return (
    <FormControl
      isInvalid={
        props.formik.touched.fileId === true &&
        props.formik.errors.fileId !== undefined
      }
    >
      <FormLabel userSelect={"none"} htmlFor="link">
        Media Upload
      </FormLabel>
      {props.formik.values.fileId !== "" && selectedFile === undefined && (
        <Spinner size="sm" />
      )}
      {props.formik.values.fileId !== "" &&
        selectedFile !== undefined &&
        selectedFile !== "unknown" && (
          <HStack>
            <ContentPreview
              initialContentType={typeToContentType[selectedFile.type]}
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
      {props.formik.values.fileId !== "" && selectedFile === "unknown" && (
        <HStack spacing={3}>
          <Text>File not found.</Text>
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
      <FormErrorMessage>
        {props.formik.errors.fileId as string}
      </FormErrorMessage>
    </FormControl>
  );
}
