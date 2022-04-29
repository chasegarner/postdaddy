import { Button, Heading, HStack, IconButton } from "@chakra-ui/react";
import React from "react";
import { Navigate, ToolbarProps } from "react-big-calendar";
import { FiArrowLeft, FiArrowRight } from "react-icons/fi";

export function CalendarToolbar(props: ToolbarProps) {
  return (
    <HStack mb={2} justify={"space-between"}>
      <Heading size={"xs"}>{props.label}</Heading>
      <HStack>
        <Button
          variant={"ghost"}
          onClick={() => props.onNavigate(Navigate.TODAY)}
        >
          Today
        </Button>
        <IconButton
          variant={"ghost"}
          aria-label="Previous month"
          icon={<FiArrowLeft />}
          onClick={() => props.onNavigate(Navigate.PREVIOUS)}
        />
        <IconButton
          variant={"ghost"}
          aria-label="Next month"
          icon={<FiArrowRight />}
          onClick={() => props.onNavigate(Navigate.NEXT)}
        />
      </HStack>
    </HStack>
  );
}
