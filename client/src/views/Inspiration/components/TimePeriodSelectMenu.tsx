import {
  Button,
  ButtonProps,
  IconButton,
  Menu,
  MenuButton,
  MenuItemOption,
  MenuList,
  MenuOptionGroup,
} from "@chakra-ui/react";
import React from "react";
import { FaRegCalendarAlt } from "react-icons/fa";
import { useIsDesktop } from "../../../hooks/desktop";

export type Period = "year" | "month" | "all_time";

interface Props {
  selectedPeriod: Period;
  onPeriodSelect: (value: Period) => void;
  size?: ButtonProps["size"];
}

export function TimePeriodSelectMenu(props: Props) {
  const isDesktop = useIsDesktop();
  return (
    <Menu>
      {isDesktop && (
        <MenuButton
          as={Button}
          backgroundColor="transparent"
          borderColor="chakra-border-color"
          borderWidth="1px"
          leftIcon={<FaRegCalendarAlt />}
          size={props.size}
        >
          {periodToLabel[props.selectedPeriod] ?? "Invalid Period"}
        </MenuButton>
      )}
      {!isDesktop && (
        <MenuButton
          as={IconButton}
          backgroundColor="transparent"
          borderColor="chakra-border-color"
          borderWidth="1px"
          icon={<FaRegCalendarAlt />}
          size={props.size}
        />
      )}
      <MenuList>
        <MenuOptionGroup
          defaultValue={props.selectedPeriod}
          onChange={(value) => props.onPeriodSelect(value as Period)}
          title="Time Period"
          type="radio"
        >
          <MenuItemOption value="month">
            {periodToLabel["month"]}
          </MenuItemOption>
          <MenuItemOption value="year">{periodToLabel["year"]}</MenuItemOption>
          <MenuItemOption value="all_time">
            {periodToLabel["all_time"]}
          </MenuItemOption>
        </MenuOptionGroup>
      </MenuList>
    </Menu>
  );
}

const periodToLabel: Record<Period, string> = {
  month: "Month",
  year: "Year",
  all_time: "All Time",
} as const;
