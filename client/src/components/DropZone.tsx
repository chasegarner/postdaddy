import {
  Button,
  Center,
  CenterProps,
  Flex,
  HStack,
  Icon,
  Square,
  Text,
  useColorModeValue,
  VStack,
} from "@chakra-ui/react";
import React from "react";
import { useDropzone } from "react-dropzone";
import { FiUploadCloud } from "react-icons/fi";

export const Dropzone = (props: CenterProps) => {
  const onDrop = React.useCallback((acceptedFiles) => {
    // Do something with the files
    console.log("Files accepted");
    console.log(acceptedFiles);
  }, []);
  // TODO: https://help.imgur.com/hc/en-us/articles/115000083326-What-files-can-I-upload-Is-there-a-size-limit-
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: "image/jpeg,image/png,image/gif",
    maxFiles: 1,
    maxSize: 20971520,
    multiple: false,
  });

  return (
    <Center
      borderWidth="3px"
      borderRadius="lg"
      borderStyle={"dashed"}
      px="6"
      py="8"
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
