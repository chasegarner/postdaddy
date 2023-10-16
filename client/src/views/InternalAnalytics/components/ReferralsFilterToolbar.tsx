import { Button, ButtonProps, Stack } from "@chakra-ui/react";
import React from "react";
import { useIsDesktop } from "../../../hooks/desktop";

interface Props {
  buttonSize: ButtonProps["size"];
  filtersEnabled: boolean;
  clearAllFilters: () => void;
}

export function ReferralsFilterToolbar(props: Props) {
  const isDesktop = useIsDesktop();

  return (
    <Stack
      alignContent="stretch"
      direction={isDesktop ? "row" : "column"}
      flex={1}
      px={isDesktop ? 0 : 4}
      rowGap={isDesktop ? "10px" : undefined}
      spacing={3}
      wrap="wrap"
    >
      {props.filtersEnabled && (
        <Button
          onClick={() => props.clearAllFilters()}
          size={props.buttonSize}
          variant="ghost"
        >
          Clear all
        </Button>
      )}
    </Stack>
  );
}
