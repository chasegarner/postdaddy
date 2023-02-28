import { HStack, IconButton } from "@chakra-ui/react";
import React from "react";
import {
  CgChevronLeft,
  CgChevronRight,
  CgPushChevronLeft,
  CgPushChevronRight,
} from "react-icons/cg";

interface Props {
  firstPageAction: () => void;
  firstPageEnabled?: boolean;
  previousPageAction: () => void;
  previousPageEnabled?: boolean;
  nextPageAction: () => void;
  nextPageEnabled?: boolean;
  lastPageAction: () => void;
  lastPageEnabled?: boolean;
}

export function PaginationButtonGroup(props: Props) {
  return (
    <HStack>
      <IconButton
        variant={"ghost"}
        aria-label="First page"
        icon={<CgPushChevronLeft />}
        onClick={props.firstPageAction}
        isDisabled={!props.firstPageEnabled}
      />
      <IconButton
        variant={"ghost"}
        aria-label="Previous page"
        icon={<CgChevronLeft />}
        onClick={props.previousPageAction}
        isDisabled={!props.previousPageEnabled}
      />
      <IconButton
        variant={"ghost"}
        aria-label="Next page"
        icon={<CgChevronRight />}
        onClick={props.nextPageAction}
        isDisabled={!props.nextPageEnabled}
      />
      <IconButton
        variant={"ghost"}
        aria-label="Last page"
        icon={<CgPushChevronRight />}
        onClick={props.lastPageAction}
        isDisabled={!props.lastPageEnabled}
      />
    </HStack>
  );
}
