import {
  Menu,
  MenuDivider,
  MenuItem,
  MenuItemOption,
  MenuList,
  MenuOptionGroup,
  Portal,
  Text,
  useColorModeValue,
  useDisclosure,
} from "@chakra-ui/react";
import * as React from "react";
import { Link } from "react-router-dom";
import { Spoofer } from "../components/Spoofer";
import {
  hasBestSubscription,
  hasUserMaxxedRedditConnections,
  reloadUserInfo,
  Team,
  useUserInfo,
} from "../context/UserInfoContext";
import { Paths } from "../routes";
import { clearLoginCookies, runPostRequest } from "../utils";
import { AccountSwitcherButton } from "./AccountSwitcherButton";

export const AccountSwitcher = () => {
  const spooferDisclosure = useDisclosure();
  const userInfo = useUserInfo();
  const { accountsMaxed } = hasUserMaxxedRedditConnections(userInfo.state);
  const showSpoofer = userInfo.state.userInfo.spoofer;

  async function setTeam(teamId: string | undefined) {
    if (teamId === undefined) {
      localStorage.removeItem("team");
    } else {
      localStorage.setItem("team", teamId);
    }
    return await reloadUserInfo(userInfo.dispatch, true, () =>
      localStorage.removeItem("team")
    );
  }

  const currentTeam = localStorage.getItem("team");
  const currentTeamName =
    currentTeam === null
      ? "personal"
      : userInfo.state.userInfo.teams?.find((team) => team.id === currentTeam)
          ?.name;

  function generateTeams(
    switchTeam: (teamId: string | undefined) => void,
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
        onClick={() => switchTeam(team.id)}
        isChecked={currentTeam === team.id}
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
        onClick={() => switchTeam(undefined)}
        isChecked={currentTeam === null}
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
        <AccountSwitcherButton />
        <MenuList
          shadow="lg"
          py="4"
          color={useColorModeValue("gray.600", "gray.200")}
          px="3"
        >
          {generateTeams(
            setTeam,
            userInfo.state.userInfo.email,
            userInfo.state.userInfo.teams
          )}
          <MenuItem as={Link} to={Paths.RedditAccounts} rounded="md">
            {accountsMaxed ? "Manage Reddit accounts" : "Add a Reddit account"}
          </MenuItem>
          <MenuItem rounded="md">Create a team</MenuItem>
          <MenuItem as={Link} to={Paths.Subscriptions}>
            {hasBestSubscription(userInfo.state)
              ? "Manage subscription"
              : "Upgrade account"}
          </MenuItem>
          <MenuDivider />
          {showSpoofer && (
            <MenuItem onClick={spooferDisclosure.onOpen}>Spoofer</MenuItem>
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
      {showSpoofer && (
        <Portal>
          <Spoofer
            isOpen={spooferDisclosure.isOpen}
            onClose={spooferDisclosure.onClose}
          ></Spoofer>
        </Portal>
      )}
    </>
  );
};
