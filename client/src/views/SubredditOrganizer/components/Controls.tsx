import { Button, HStack } from "@chakra-ui/react";
import React from "react";
import { BsPlusLg } from "react-icons/bs";
import { FaFilter } from "react-icons/fa";

export function Controls() {
  return (
    <HStack>
      <Button leftIcon={<FaFilter />}>Filter</Button>
      <Button colorScheme="blue" leftIcon={<BsPlusLg />}>
        Add
      </Button>
    </HStack>
  );
}
