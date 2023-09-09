import { As, IconButtonProps } from "@chakra-ui/react";
import React from "react";
import { SidebarLink } from "../components/SidebarLink";
import { LinkSidebarButton } from "./IconButtonSidebar/LinkSidebarButton";

interface Props {
  label: string;
  icon: IconButtonProps["icon"];
  asIcon: As;
  badge?: string;
  accentColor?: [string, string];
  location?: string;
  matchLocation?: string;
  isDesktop: boolean;
  onClick: () => void;
  className?: string;
}

export function SidebarItem(props: Props) {
  const {
    label,
    icon,
    asIcon,
    badge,
    accentColor,
    location,
    matchLocation,
    isDesktop,
    onClick,
    className,
  } = props;

  if (isDesktop) {
    return (
      <LinkSidebarButton
        accentColor={accentColor}
        aria-label={`Go to ${label}`}
        badge={badge}
        hoverText={label}
        icon={icon}
        location={location}
        matchLocation={matchLocation}
        onClick={onClick}
        className={className}
      />
    );
  }
  return (
    <SidebarLink
      badge={badge}
      icon={asIcon}
      location={location}
      matchLocation={matchLocation}
      onClick={onClick}
    >
      {label}
    </SidebarLink>
  );
}
