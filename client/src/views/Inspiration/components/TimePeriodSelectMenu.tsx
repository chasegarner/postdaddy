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

export type Period = "year" | "month" | "all";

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
          size={props.size}
          borderColor={"chakra-border-color"}
          borderWidth="1px"
          backgroundColor={"transparent"}
          as={Button}
          leftIcon={<FaRegCalendarAlt />}
        >
          {periodToLabel[props.selectedPeriod] ?? "Invalid Period"}
        </MenuButton>
      )}
      {!isDesktop && (
        <MenuButton
          size={props.size}
          borderColor={"chakra-border-color"}
          borderWidth="1px"
          backgroundColor={"transparent"}
          as={IconButton}
          icon={<FaRegCalendarAlt />}
        ></MenuButton>
      )}
      <MenuList>
        <MenuOptionGroup
          title="Time Period"
          defaultValue={props.selectedPeriod}
          type="radio"
          onChange={(value) => props.onPeriodSelect(value as Period)}
        >
          <MenuItemOption value="month">
            {periodToLabel["month"]}
          </MenuItemOption>
          <MenuItemOption value="year">{periodToLabel["year"]}</MenuItemOption>
          <MenuItemOption value="all">{periodToLabel["all"]}</MenuItemOption>
        </MenuOptionGroup>
      </MenuList>
    </Menu>
  );
}

const periodToLabel: Record<Period, string> = {
  month: "Month",
  year: "Year",
  all: "All Time",
} as const;
