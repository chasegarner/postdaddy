import {
  As,
  ButtonProps,
  IconButtonProps,
  useBreakpointValue,
} from "@chakra-ui/react";
import React from "react";
import { SidebarLink } from "../components/SidebarLink";
import { LinkSidebarButton } from "./IconButtonSidebar/LinkSidebarButton";

interface Props extends ButtonProps {
  label: string;
  icon: IconButtonProps["icon"];
  asIcon: As;
  badge?: string;
  accentColor?: [string, string];
  location?: string;
  isDesktop: boolean;
}

export function SidebarItem(props: Props) {
  const {
    label,
    icon,
    asIcon,
    badge,
    accentColor,
    location,
    isDesktop,
    ...buttonProps
  } = props;

  if (isDesktop) {
    return (
      <LinkSidebarButton
        aria-label={`Go to ${label}`}
        location={location}
        icon={icon}
        hoverText={label}
        accentColor={accentColor}
        badge={badge}
        {...buttonProps}
      />
    );
  } else {
    return (
      <SidebarLink
        location={location}
        badge={badge}
        icon={asIcon}
        {...buttonProps}
      >
        {label}
      </SidebarLink>
    );
  }
}
