import { Button, Heading, HStack, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FiUpload } from "react-icons/fi";
import { useIsDesktop } from "../../hooks/desktop";

interface Props {
  onUploadClick?: () => void;
  onClearFilters?: () => void;
}

export function NoFilesView(props: Props) {
  const isDesktop = useIsDesktop();
  const { onUploadClick, onClearFilters } = props;
  return (
    <Stack
      align="center"
      flex={1}
      height="100%"
      justify="center"
      px="6"
      py="10"
    >
      <Stack spacing={1}>
        <Heading size={isDesktop ? "sm" : "xs"} textAlign="center">
          No Files
        </Heading>
        <Text fontSize={isDesktop ? "lg" : "md"} textAlign="center">
          {onClearFilters === undefined
            ? "Upload files to use them in posts."
            : "No files match the selected filters."}
        </Text>
      </Stack>
      <HStack pt="2">
        {onUploadClick && (
          <Button
            colorScheme="blue"
            leftIcon={<FiUpload />}
            onClick={onUploadClick}
            size={isDesktop ? "md" : "sm"}
          >
            Upload Files
          </Button>
        )}
        {onClearFilters && (
          <Button size={isDesktop ? "md" : "sm"} onClick={onClearFilters}>
            Clear Filters
          </Button>
        )}
      </HStack>
    </Stack>
  );
}
