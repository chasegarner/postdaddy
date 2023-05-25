import {
  Menu,
  MenuDivider,
  MenuItem,
  MenuItemOption,
  MenuList,
  MenuOptionGroup,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import * as React from "react";
import { Link } from "react-router-dom";
import {
  hasBestSubscription,
  hasUserMaxxedRedditConnections,
  useApplicationContext,
  useContextDispatch,
  useLoggedIn,
} from "../context/UserInfoContext";
import { Team } from "../model/app-context";
import { Paths } from "../routes";
import { attemptSwitchTeam, getActiveTeam } from "../team";
import { logout } from "../api/logout";

interface Props {
  openSpooferWindow: () => void;
  position: "sidebar" | "navbar";
  children: React.ReactNode;
}

export const UserMenu = (props: Props) => {
  const appContext = useApplicationContext();
  const contextDispatch = useContextDispatch();
  const { accountsMaxed } = hasUserMaxxedRedditConnections(appContext);
  const { logoutUi } = useLoggedIn();

  const currentTeam = getActiveTeam(appContext);
  const currentTeamName =
    currentTeam?.id === undefined ? "personal" : currentTeam?.id;

  function generateTeamButtons(
    switchTeam: (
      teamId: string | undefined,
      contextId: string | undefined,
      contextDispatch: ReturnType<typeof useContextDispatch>
    ) => void,
    email?: string,
    teams?: Team[]
  ) {
    if (teams === undefined || teams.length === 0) {
      return null;
    }

    const menuItems = teams.map((team) => (
      <MenuItemOption
        key={team.id}
        value={team.id}
        fontWeight="semibold"
        rounded="md"
        onClick={() =>
          switchTeam(team.id, team.contexts[0]?.id, contextDispatch)
        }
      >
        {team.name}
      </MenuItemOption>
    ));

    menuItems.unshift(
      <MenuItemOption
        key={"first"}
        value="personal"
        fontWeight="semibold"
        rounded="md"
        onClick={() => switchTeam(undefined, undefined, contextDispatch)}
      >
        Personal Account
      </MenuItemOption>
    );

    return (
      <>
        <Text fontWeight="medium" mb="2">
          {email}
        </Text>
        <MenuOptionGroup value={currentTeamName}>{menuItems}</MenuOptionGroup>
        <MenuDivider />
      </>
    );
  }

  return (
    <>
      <Menu
        placement={props.position === "navbar" ? "bottom-start" : "right-end"}
        size={"sm"}
      >
        {props.children}
        <MenuList
          shadow="lg"
          py="4"
          color={useColorModeValue("gray.600", "gray.200")}
          px="3"
          zIndex={"4000"}
        >
          {generateTeamButtons(
            attemptSwitchTeam,
            appContext.user.email,
            appContext.user.teams
          )}
          <MenuItem as={Link} to={Paths.ConnectedAccounts} rounded="md">
            {accountsMaxed ? "Manage Reddit accounts" : "Add a Reddit account"}
          </MenuItem>
          {/* This should do more than redirecting to the Teams pane */}
          <MenuItem as={Link} to={Paths.Teams} rounded="md">
            Create a team
          </MenuItem>
          <MenuItem as={Link} to={Paths.Subscription}>
            {hasBestSubscription(appContext)
              ? "Manage subscription"
              : "Upgrade account"}
          </MenuItem>
          <MenuDivider />
          {appContext.user.spoofer && (
            <>
              <MenuItem
                command="⇧⌃P"
                onClick={() => {
                  props.openSpooferWindow();
                }}
              >
                Spoof account...
              </MenuItem>
              <MenuDivider />
            </>
          )}
          <MenuDivider />
          <MenuItem
            onClick={() => {
              logoutUi();
              logout();
            }}
            rounded="md"
          >
            Logout
          </MenuItem>
        </MenuList>
      </Menu>
    </>
  );
};
