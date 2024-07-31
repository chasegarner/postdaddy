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
import { ContentFile } from "@/api/content";
import { useActionModal } from "@/components/ActionDialog";
import { ContentPreview, typeToContentType } from "@/components/ContentPreview";
import { showErrorNotification } from "@/context/NotificationContext";
import { ChooseFileModal } from "@/views/CreateView/components/ChooseFileModal";
import { FaQuestion } from "react-icons/fa";
import { RedditPostValidationRules } from "@/model/validation";
import { CreateStandalonePostState } from "@/model/standalone";
import { FormikProps } from "formik";
import { PostWarning } from "../../../api/warnings";
import { PostWarningStack } from "./PostWarningStack";

type FormikWithFileIdField = Pick<CreateStandalonePostState, "fileId">;

interface Props<T extends FormikWithFileIdField> {
  formik: FormikProps<T>;
  validationRules: RedditPostValidationRules | undefined;
  selectedFile: ContentFile | "loading" | "unknown" | undefined;
  setSelectedFile: (
    file: ContentFile | "loading" | "unknown" | undefined,
  ) => void;
  mode: "label" | "placeholder";
  accountName: string;
  subredditName: string;
  warnings: PostWarning[] | undefined;
}

export function FormImageInput<T extends FormikWithFileIdField>(
  props: Props<T>,
) {
  const {
    formik,
    validationRules,
    selectedFile,
    setSelectedFile,
    accountName,
    subredditName,
    warnings,
  } = props;
  const toast = useToast();
  const { pushModal } = useActionModal();

  const fileIsUnknown =
    formik.values.fileId !== "" && selectedFile === "unknown";

  const fileIsProcessing =
    formik.values.fileId === "" && selectedFile === "loading";

  return (
    <FormControl
      isInvalid={
        (formik.touched.fileId === true &&
          formik.errors.fileId !== undefined) ||
        fileIsUnknown
      }
    >
      {props.mode === "label" && (
        <FormLabel htmlFor="link" userSelect="none">
          Post Media
        </FormLabel>
      )}
      <PostWarningStack
        accountName={accountName}
        subredditName={subredditName}
        warnings={warnings}
      />
      {formik.values.fileId !== "" && selectedFile === undefined && (
        <Spinner size="sm" />
      )}
      {formik.values.fileId !== "" &&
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
                  formik.setFieldValue("fileId", "");
                  setSelectedFile(undefined);
                }}
              >
                Clear Selection
              </Button>
            </HStack>
            {validationRules !== undefined && (
              <Text fontSize={"sm"}>
                File will be uploaded to{" "}
                {
                  uploadDestinationToDisplayName[
                    determineMediaUploadDestination(
                      selectedFile,
                      validationRules,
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
              formik.setFieldValue("fileId", "");
              setSelectedFile(undefined);
            }}
          >
            Clear Selection
          </Button>
        </HStack>
      )}
      {!fileIsProcessing && formik.values.fileId === "" && (
        <Button
          onClick={() =>
            pushModal(ChooseFileModal, {
              onUploadComplete: () => {
                setSelectedFile("loading");
              },
              onSelect: (file, uuid) => {
                formik.setFieldValue("fileId", uuid);
                setSelectedFile(file);
              },
              onUploadFailure: (error) => {
                showErrorNotification(toast, "Failed to upload file", error);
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
          : (formik.errors.fileId as string)}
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
