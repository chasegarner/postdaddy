import {
  Button,
  Flex,
  FormControl,
  FormErrorMessage,
  FormLabel,
  HStack,
  Icon,
  Spinner,
  Stack,
  Text,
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
import { RedditPostValidationRules } from "../../../model/validation";

interface Props {
  formik: FormikType;
  validationRules: RedditPostValidationRules | undefined;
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
          <Stack spacing={2}>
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
            {props.validationRules !== undefined && (
              <Text fontSize={"sm"}>
                File will be uploaded to{" "}
                {
                  uploadDestinationToDisplayName[
                    determineMediaUploadDestination(
                      selectedFile,
                      props.validationRules,
                    )
                  ]
                }
              </Text>
            )}
          </Stack>
        )}
      {fileIsProcessing && <Spinner size="sm" />}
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

type UploadDestination = "reddit" | "redgifs" | "imgvault";

const uploadDestinationToDisplayName: Record<UploadDestination, string> = {
  reddit: "Reddit.com",
  redgifs: "RedGIFs.com",
  imgvault: "imgvau.lt",
};

function determineMediaUploadDestination(
  file: ContentFile,
  validationRules: RedditPostValidationRules,
): UploadDestination {
  // If you make changes to this function, changes must also be made in "post.py" in the PostSubmissionService
  // You must also update the documentation page
  if (file.type === "image") {
    if (validationRules.images_enabled) {
      return "reddit";
    }
    return file.classification === "adult" ? "redgifs" : "imgvault";
  } else if (file.type === "video") {
    if (
      validationRules.videos_enabled === false ||
      validationRules.nsfw ||
      file.classification !== "sfw"
    ) {
      return file.classification === "adult" ? "redgifs" : "imgvault";
    }
    return "reddit";
  } else {
    if (validationRules.gifs_enabled) {
      return "reddit";
    }
    return file.classification === "adult" ? "redgifs" : "imgvault";
  }
}
