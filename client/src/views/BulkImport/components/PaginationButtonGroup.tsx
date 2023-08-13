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
        aria-label="First page"
        icon={<CgPushChevronLeft />}
        isDisabled={!props.firstPageEnabled}
        onClick={props.firstPageAction}
        variant="ghost"
      />
      <IconButton
        aria-label="Previous page"
        icon={<CgChevronLeft />}
        isDisabled={!props.previousPageEnabled}
        onClick={props.previousPageAction}
        variant="ghost"
      />
      <IconButton
        aria-label="Next page"
        icon={<CgChevronRight />}
        isDisabled={!props.nextPageEnabled}
        onClick={props.nextPageAction}
        variant="ghost"
      />
      <IconButton
        aria-label="Last page"
        icon={<CgPushChevronRight />}
        isDisabled={!props.lastPageEnabled}
        onClick={props.lastPageAction}
        variant="ghost"
      />
    </HStack>
  );
}
