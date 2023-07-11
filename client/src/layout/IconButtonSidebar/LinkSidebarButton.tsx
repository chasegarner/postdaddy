import { Tooltip } from "@chakra-ui/react";
import * as React from "react";
import { Link, useLocation } from "react-router-dom";
import { SidebarButton, SidebarButtonProps } from "./SidebarButton";

interface LinkSidebarButtonProps extends Omit<SidebarButtonProps, "active"> {
  hoverText: string;
  location?: string;
  matchLocation?: string;
}

export function LinkSidebarButton(props: LinkSidebarButtonProps) {
  const { hoverText, location, matchLocation, ...buttonProps } = props;

  const currentLocation = useLocation();

  const active =
    location !== undefined &&
    currentLocation.pathname.startsWith(matchLocation ?? location);
  const activeLink = location && !buttonProps.isDisabled;

  return (
    <Tooltip
      fontSize={"18"}
      label={props.hoverText}
      placement="right"
      px="10"
      gutter={16}
    >
      <span>
        {activeLink && (
          <SidebarButton
            active={active}
            as={Link}
            to={location}
            {...buttonProps}
          />
        )}
        {!activeLink && <SidebarButton active={active} {...buttonProps} />}
      </span>
    </Tooltip>
  );
}
