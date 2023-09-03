import {
  Button,
  Flex,
  FormControl,
  FormErrorMessage,
  FormLabel,
  HStack,
  Icon,
  Spinner,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { ContentFile, getContentFile } from "../../../api/content";
import { useActionModal } from "../../../components/ActionDialog";
import {
  ContentPreview,
  typeToContentType,
} from "../../../components/ContentPreview";
import { showApiError } from "../../../context/NotificationContext";
import { ChooseFileModal } from "../components/ChooseFileModal";
import { FormikType } from "../shared";
import { FaQuestion } from "react-icons/fa";

interface Props {
  formik: FormikType;
}

export function FormImageInput(props: Props) {
  const toast = useToast();
  const { pushModal } = useActionModal();
  const [selectedFile, setSelectedFile] = React.useState<
    ContentFile | "loading" | "unknown" | undefined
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

  const fileIsUnknown =
    props.formik.values.fileId !== "" && selectedFile === "unknown";

  const fileIsProcessing =
    props.formik.values.fileId === "" && selectedFile === "loading";

  return (
    <FormControl
      isInvalid={
        (props.formik.touched.fileId === true &&
          props.formik.errors.fileId !== undefined) ||
        fileIsUnknown
      }
    >
      <FormLabel htmlFor="link" userSelect="none">
        Media Upload
      </FormLabel>
      {props.formik.values.fileId !== "" && selectedFile === undefined && (
        <Spinner size="sm" />
      )}
      {props.formik.values.fileId !== "" &&
        selectedFile !== undefined &&
        selectedFile !== "unknown" &&
        selectedFile !== "loading" && (
          <HStack>
            <ContentPreview
              content={selectedFile.url}
              initialContentType={typeToContentType[selectedFile.type]}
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
      {fileIsProcessing && <Spinner size={"sm"} />}
      {fileIsUnknown && (
        <HStack spacing={3}>
          <Flex
            align="center"
            borderColor="gray.400"
            borderRadius="lg"
            borderWidth="1px"
            boxSize="10"
            justify="center"
          >
            <Icon as={FaQuestion} boxSize={5} color="gray.400" />
          </Flex>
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
      {!fileIsProcessing && props.formik.values.fileId === "" && (
        <Button
          onClick={() =>
            pushModal(ChooseFileModal, {
              onUploadComplete: () => {
                setSelectedFile("loading");
              },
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
        {fileIsUnknown
          ? "File does not exist."
          : (props.formik.errors.fileId as string)}
      </FormErrorMessage>
    </FormControl>
  );
}
