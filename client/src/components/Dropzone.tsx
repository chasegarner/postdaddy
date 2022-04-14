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

const BYTES_IN_A_MEGABYTE = 1000000;

export interface BaseDropzoneProps {
  maxSizeInMegabytes: number;
  acceptedMimeTypes: string[];
  loading: boolean;
  onFileDrop: (file: File, clearDropzone: () => void) => void;
  onFileRejected: (file: File, code: string) => void;
  onClear: () => void;
}

export interface DropzoneProps extends CenterProps, BaseDropzoneProps {}

interface Preview {
  file: File;
  previewUrl: string;
}

export const Dropzone = (props: DropzoneProps) => {
  const [file, setFile] = React.useState<Preview | undefined>();

  const onDrop = React.useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length < 1) {
      return;
    }
    setFile({
      file: acceptedFiles[0]!,
      previewUrl: URL.createObjectURL(acceptedFiles[0]!),
    });
    props.onFileDrop(acceptedFiles[0]!, () => {
      setFile(undefined);
      props.onClear();
    });
  }, []);
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    onDropRejected: (rejections, event) => {
      props.onFileRejected(rejections[0]!.file, rejections[0]!.errors[0]!.code);
    },
    accept: props.acceptedMimeTypes.join(","),
    maxFiles: 1,
    maxSize: props.maxSizeInMegabytes * BYTES_IN_A_MEGABYTE,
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
