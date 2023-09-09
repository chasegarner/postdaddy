import { Tooltip } from "@chakra-ui/react";
import * as React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { SidebarButton, SidebarButtonProps } from "./SidebarButton";

interface LinkSidebarButtonProps extends Omit<SidebarButtonProps, "active"> {
  hoverText: string;
  location?: string;
  matchLocation?: string;
  className?: string;
}

export function LinkSidebarButton(props: LinkSidebarButtonProps) {
  const {
    hoverText,
    location,
    matchLocation,
    onClick,
    className,
    ...sidebarButtonProps
  } = props;

  const currentLocation = useLocation();
  const navigate = useNavigate();

  const active =
    location !== undefined &&
    currentLocation.pathname.startsWith(matchLocation ?? location);

  return (
    <Tooltip
      fontSize="16"
      gutter={16}
      label={hoverText}
      placement="right"
      px="8"
    >
      <span>
        <SidebarButton
          active={active}
          onClick={() => {
            if (location !== undefined) {
              navigate(location);
            }
            onClick?.();
          }}
          className={className}
          {...sidebarButtonProps}
        />
      </span>
    </Tooltip>
  );
}
