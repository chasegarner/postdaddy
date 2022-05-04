import { Button, Heading, HStack, IconButton } from "@chakra-ui/react";
import React from "react";
import { FiArrowLeft, FiArrowRight } from "react-icons/fi";

export function CalendarToolbar() {
  return (
    <HStack mb={2} justify={"space-between"}>
      <Heading size={"xs"}>{}</Heading>
      <HStack>
        <Button variant={"ghost"} onClick={() => null}>
          Today
        </Button>
        <IconButton
          variant={"ghost"}
          aria-label="Previous month"
          icon={<FiArrowLeft />}
          onClick={() => null}
        />
        <IconButton
          variant={"ghost"}
          aria-label="Next month"
          icon={<FiArrowRight />}
          onClick={() => null}
        />
      </HStack>
    </HStack>
  );
}
