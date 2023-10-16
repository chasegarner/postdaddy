import {
  Menu,
  MenuDivider,
  MenuItem,
  MenuList,
  useColorModeValue,
} from "@chakra-ui/react";
import * as React from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  hasSubscription,
  useApplicationContext,
  useLoggedIn,
} from "../context/UserInfoContext";
import { Paths } from "../routes";
import { logout } from "../api/logout";
import { useIsDesktop } from "../hooks/desktop";
import { Crisp } from "crisp-sdk-web";
import { useActionModal } from "./ActionDialog";
import { SwitchColorModeModal } from "./SwitchColorModeModal";

interface Props {
  openSpooferWindow: () => void;
  position: "sidebar" | "navbar";
  children: React.ReactNode;
}

export function UserMenu(props: Props) {
  const appContext = useApplicationContext();
  const isDesktop = useIsDesktop();
  const navigate = useNavigate();
  const { logoutUi } = useLoggedIn();

  const { pushModal } = useActionModal();

  return (
    <Menu
      placement={props.position === "navbar" ? "bottom-start" : "right-end"}
      size="sm"
    >
      {props.children}
      <MenuList
        color={useColorModeValue("gray.600", "gray.200")}
        px="3"
        py="4"
        shadow="lg"
      >
        {!isDesktop && (
          <MenuItem as={Link} to={Paths.Settings}>
            Update settings
          </MenuItem>
        )}
        <MenuItem as={Link} to={Paths.ConnectedAccounts}>
          Connect social accounts
        </MenuItem>
        <MenuItem as={Link} to={Paths.Subscription}>
          {hasSubscription(appContext) ? "Manage subscription" : "Upgrade plan"}
        </MenuItem>
        {!isDesktop && (
          <>
            <MenuDivider />
            <MenuItem onClick={() => pushModal(SwitchColorModeModal, {})}>
              Change color mode
            </MenuItem>
          </>
        )}
        <MenuDivider />
        {appContext.user.admin && (
          <>
            <MenuItem onClick={() => navigate(Paths.AdminPanel)}>
              Admin panel
            </MenuItem>
            <MenuItem onClick={() => navigate(Paths.ReferralDashboard)}>
              Referrals dashboard
            </MenuItem>
            <MenuItem onClick={() => Crisp.chat.hide()}>
              Hide chat bubble
            </MenuItem>
          </>
        )}
        {appContext.user.spoofer && (
          <MenuItem
            command="⇧⌃P"
            onClick={() => {
              props.openSpooferWindow();
            }}
          >
            Spoof account...
          </MenuItem>
        )}
        {(appContext.user.admin || appContext.user.spoofer) && <MenuDivider />}
        <MenuItem
          onClick={() => {
            logoutUi();
            logout();
          }}
        >
          Logout
        </MenuItem>
      </MenuList>
    </Menu>
  );
}
