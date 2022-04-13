import {
  Button,
  Center,
  CenterProps,
  HStack,
  Icon,
  IconButton,
  Img,
  Spinner,
  Square,
  Text,
  useColorModeValue,
  VStack,
} from "@chakra-ui/react";
import React from "react";
import { useDropzone } from "react-dropzone";
import { FiTrash2, FiUploadCloud } from "react-icons/fi";

export interface DropzoneProps extends CenterProps {
  loading: boolean;
  onFileDrop: (file: File, clearDropzone: () => void) => void;
  onClear: () => void;
}

interface Preview {
  file: File;
  previewUrl: string;
}

export const Dropzone = (props: DropzoneProps) => {
  const [file, setFile] = React.useState<Preview | undefined>();

  const onDrop = React.useCallback((acceptedFiles: File[]) => {
    setFile({
      file: acceptedFiles[0]!,
      previewUrl: URL.createObjectURL(acceptedFiles[0]!),
    });
    props.onFileDrop(acceptedFiles[0]!, () => {
      setFile(undefined);
      props.onClear();
    });
  }, []);
  // TODO: https://help.imgur.com/hc/en-us/articles/115000083326-What-files-can-I-upload-Is-there-a-size-limit-
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: "image/jpeg,image/png,image/gif",
    maxFiles: 1,
    maxSize: 20971520,
    multiple: false,
  });

  if (file !== undefined) {
    return (
      <>
        <Center
          borderWidth="1px"
          borderRadius="lg"
          px="6"
          py="8"
          bg={useColorModeValue("white", "gray.800")}
          {...props}
        >
          {props.loading && <Spinner />}
          {!props.loading && (
            <>
              <Img maxH={"200px"} src={file.previewUrl}></Img>
              <IconButton
                position={"absolute"}
                top={"2.75rem"}
                right={"1.25rem"}
                icon={<FiTrash2 fontSize="1.25rem" />}
                variant="solid"
                aria-label="Delete account"
                onClick={() => {
                  URL.revokeObjectURL(file.previewUrl);
                  setFile(undefined);
                  props.onClear();
                }}
              />
            </>
          )}
        </Center>
      </>
    );
  }

  return (
    <Center
      borderWidth="3px"
      borderRadius="lg"
      borderStyle={"dashed"}
      px="6"
      py="10"
      bg={useColorModeValue("white", "gray.800")}
      {...props}
      {...getRootProps()}
    >
      <input {...getInputProps()}></input>
      <VStack spacing="3">
        <Square size="10" bg="bg-subtle" borderRadius="lg">
          <Icon as={FiUploadCloud} boxSize="5" color="muted" />
        </Square>
        <VStack spacing="1">
          <HStack spacing="1" whiteSpace="nowrap">
            <Button variant="link" colorScheme="blue" size="sm">
              Click to upload
            </Button>
            <Text fontSize="sm" color="muted">
              or drag and drop
            </Text>
          </HStack>
          <Text fontSize="xs" color="muted">
            PNG, JPG or GIF up to 2MB
          </Text>
        </VStack>
      </VStack>
    </Center>
  );
};
