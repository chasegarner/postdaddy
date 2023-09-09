import React from "react";
import { SidebarItem } from "../../layout/SidebarItem";
import { FaNewspaper } from "react-icons/fa6";
import { useIsDesktop } from "../../hooks/desktop";
import { useFrillWidget } from "./hooks";

export function SidebarFrillWidget() {
  useFrillWidget("9017dd15-0612-40f7-a647-c4ea998e3856");

  const isDesktop = useIsDesktop();

  return (
    <SidebarItem
      asIcon={FaNewspaper}
      icon={<FaNewspaper />}
      isDesktop={isDesktop}
      label="Product Updates"
      onClick={() => {}}
      className="frill"
    />
  );
}
