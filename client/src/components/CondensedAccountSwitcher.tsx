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
  useUserInfo,
} from "../context/UserInfoContext";
import { Team } from "../model/app-context";
import { Paths } from "../routes";
import { attemptSwitchTeam, getActiveTeam } from "../team";
import { AccountSwitcherButton } from "./AccountSwitcherButton";
import { CondensedAccountSwitcherButton } from "./CondensedAccountSwitcherButton";

interface Props {
  closeSidebar: () => void;
  openSpooferWindow: () => void;
}

export const CondensedAccountSwitcher = (props: Props) => {
  const userInfo = useUserInfo();
  const { accountsMaxed } = hasUserMaxxedRedditConnections(userInfo.state);

  const currentTeam = getActiveTeam(userInfo);
  const currentTeamName =
    currentTeam?.id === undefined ? "personal" : currentTeam?.id;

  function generateTeamButtons(
    switchTeam: (
      teamId: string | undefined,
      contextId: string | undefined,
      userInfo: ReturnType<typeof useUserInfo>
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
        onClick={() => switchTeam(team.id, team.contexts[0]?.id, userInfo)}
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
        onClick={() => switchTeam(undefined, undefined, userInfo)}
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
      <Menu placement="top">
        <CondensedAccountSwitcherButton
          selectedTeam={currentTeam}
          hasTeams={
            userInfo.state.userInfo.teams !== undefined &&
            userInfo.state.userInfo.teams.length > 0
          }
        />
        <MenuList
          shadow="lg"
          py="4"
          color={useColorModeValue("gray.600", "gray.200")}
          px="3"
        >
          {generateTeamButtons(
            attemptSwitchTeam,
            userInfo.state.userInfo.email,
            userInfo.state.userInfo.teams
          )}
          <MenuItem as={Link} to={Paths.RedditAccounts} rounded="md">
            {accountsMaxed ? "Manage Reddit accounts" : "Add a Reddit account"}
          </MenuItem>
          {/* TODO: This should do more than redirecting to the Teams pane */}
          <MenuItem as={Link} to={Paths.Teams} rounded="md">
            Create a team
          </MenuItem>
          <MenuItem as={Link} to={Paths.Subscription}>
            {hasBestSubscription(userInfo.state)
              ? "Manage subscription"
              : "Upgrade account"}
          </MenuItem>
          <MenuDivider />
          {userInfo.state.userInfo.spoofer && (
            <>
              <MenuItem
                command="⇧⌃P"
                onClick={() => {
                  props.openSpooferWindow();
                  props.closeSidebar();
                }}
              >
                Spoof account...
              </MenuItem>
              <MenuDivider />
            </>
          )}
          <MenuItem isDisabled={true}>{`Build Version: ${
            process.env["GIT_VERSION"] as string
          }`}</MenuItem>
          {/* <MenuDivider />
        <MenuItem onClick={() => logout()} rounded="md">
          Logout
        </MenuItem> */}
        </MenuList>
      </Menu>
    </>
  );
};
