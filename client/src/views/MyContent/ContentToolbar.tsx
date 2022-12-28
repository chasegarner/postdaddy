import { Button, Divider, HStack, Stack } from "@chakra-ui/react";
import React from "react";
import { FaFilter, FaSortAmountDown } from "react-icons/fa";
import { FiUpload } from "react-icons/fi";

interface Props {
  onUploadClick: () => void;
}

export function ContentToolbar(props: Props) {
  return (
    <Stack spacing={6}>
      <HStack justify={"space-between"}>
        <HStack>
          <Button
            leftIcon={<FiUpload />}
            colorScheme={"blue"}
            onClick={props.onUploadClick}
          >
            Upload
          </Button>
        </HStack>
        <HStack>
          <Button leftIcon={<FaSortAmountDown />}>Sort</Button>
          <Button leftIcon={<FaFilter />}>Filter</Button>
        </HStack>
      </HStack>
      <Divider />
    </Stack>
  );
}
