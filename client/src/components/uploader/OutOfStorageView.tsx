import React from "react";
import { Paths } from "@/routes";
import { Button, Heading, HStack, Stack, Text } from "@chakra-ui/react";
import { FaArrowUp } from "react-icons/fa";
import { FiX } from "react-icons/fi";
import { useNavigate } from "react-router-dom";

type Props = {
  onClose?: () => void;
};

export function OutOfStorageView(props: Props) {
  const { onClose } = props;
  const navigate = useNavigate();

  return (
    <Stack minHeight="30vh" align="center" justify="center">
      <Heading fontSize="4xl">Upload limit reached.</Heading>
      <Text fontSize="lg" fontWeight="medium">
        Delete unused files or update your plan for additional storage space.
      </Text>
      <HStack pt="5">
        <Button
          colorScheme="blue"
          leftIcon={<FaArrowUp />}
          onClick={() => navigate(Paths.Subscription)}
        >
          Upgrade
        </Button>
        {props.onClose && (
          <Button leftIcon={<FiX />} onClick={onClose}>
            Close
          </Button>
        )}
      </HStack>
    </Stack>
  );
}
