import { Button, Heading, HStack, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FiUpload } from "react-icons/fi";

interface Props {
  onUploadClick: () => void;
}

export function NoFilesView(props: Props) {
  const { onUploadClick } = props;
  return (
    <Stack
      py="10"
      px="6"
      flex={1}
      height="100%"
      justify="center"
      align="center"
    >
      <Heading size={"sm"}>No Files Uploaded</Heading>
      <Text fontSize={"lg"}>Upload files to use them in posts.</Text>
      <HStack pt="2">
        <Button
          size={"sm"}
          leftIcon={<FiUpload />}
          onClick={onUploadClick}
          colorScheme="blue"
        >
          Upload Files
        </Button>
      </HStack>
    </Stack>
  );
}
