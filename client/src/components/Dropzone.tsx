import {
  Button,
  Center,
  CenterProps,
  HStack,
  Icon,
  IconButton,
  Spinner,
  Square,
  Stack,
  Text,
  useColorModeValue,
  VStack,
} from "@chakra-ui/react";
import React from "react";
import { Accept, useDropzone } from "react-dropzone";
import { FiTrash2, FiUploadCloud } from "react-icons/fi";

const BYTES_IN_A_MEGABYTE = 1_000_000;

export interface DropzoneProps {
  maxSizeInMegabytes: number;
  acceptedMimeTypes: Accept;
  description: string;
  loading: boolean;
  onFileDrop: (file: File, clearDropzone: () => void) => void;
  onFileRejected: (file: File, code: string) => void;
  onClear: () => void;
  centerProps?: CenterProps;
  children?: React.ReactNode;
  loadingChildren?: React.ReactNode;
}

interface Preview {
  file: File;
  previewUrl: string;
}

export function Dropzone(props: DropzoneProps) {
  const [file, setFile] = React.useState<Preview | undefined>();

  const onDrop = React.useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length === 0) {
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
    accept: props.acceptedMimeTypes,
    maxFiles: 1,
    maxSize: props.maxSizeInMegabytes * BYTES_IN_A_MEGABYTE,
    multiple: false,
  });

  const backgroundColor = useColorModeValue("white", "gray.800");

  if (file !== undefined) {
    return (
      <Center
        bg={backgroundColor}
        borderRadius="lg"
        borderWidth="1px"
        px="6"
        py="8"
        {...props.centerProps}
        pos="relative"
      >
        {props.loading && (
          <Stack align="center" spacing={4}>
            <Spinner />
            {props.loadingChildren}
          </Stack>
        )}
        {!props.loading && (
          <>
            <IconButton
              aria-label="Clear upload"
              icon={<FiTrash2 fontSize="1.25rem" />}
              onClick={() => {
                URL.revokeObjectURL(file.previewUrl);
                setFile(undefined);
                props.onClear();
              }}
              position="absolute"
              right="1.25rem"
              top="1rem"
              variant="solid"
            />
            {props.children}
          </>
        )}
      </Center>
    );
  }

  return (
    <Center
      bg={backgroundColor}
      borderRadius="lg"
      borderStyle="dashed"
      borderWidth="3px"
      px="6"
      py="10"
      {...props.centerProps}
      {...getRootProps()}
    >
      <input {...getInputProps()} />
      <VStack spacing="3">
        <Square bg="bg-subtle" borderRadius="lg" size="10">
          <Icon as={FiUploadCloud} boxSize="5" color="muted" />
        </Square>
        <VStack spacing="1">
          <HStack spacing="1" whiteSpace="nowrap">
            <Button colorScheme="blue" size="sm" variant="link">
              Click to upload
            </Button>
            <Text color="muted" fontSize="sm">
              or drag and drop
            </Text>
          </HStack>
          <Text align="center" color="muted" fontSize="xs">
            {props.description}
          </Text>
        </VStack>
      </VStack>
    </Center>
  );
}
