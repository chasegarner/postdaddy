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
  Team,
  useUserInfo,
} from "../context/UserInfoContext";
import { Paths } from "../routes";
import { clearLoginCookies, runPostRequest } from "../utils";
import { AccountSwitcherButton } from "./AccountSwitcherButton";

export const AccountSwitcher = () => {
  const userInfo = useUserInfo();
  const { accountsMaxed } = hasUserMaxxedRedditConnections(userInfo.state);
  return (
    <Menu placement="top">
      <AccountSwitcherButton />
      <MenuList
        shadow="lg"
        py="4"
        color={useColorModeValue("gray.600", "gray.200")}
        px="3"
      >
        {/* {generateTeams(
          userInfo.state.userInfo.email,
          userInfo.state.userInfo.teams
        )} */}
        <MenuItem as={Link} to={Paths.RedditAccounts} rounded="md">
          {accountsMaxed ? "Manage Reddit accounts" : "Add a Reddit account"}
        </MenuItem>
        {/* <MenuItem rounded="md">Create a team</MenuItem> */}
        <MenuItem as={Link} to={Paths.Subscriptions}>
          {hasBestSubscription(userInfo.state)
            ? "Manage subscription"
            : "Upgrade account"}
        </MenuItem>
        <MenuDivider />
        <MenuItem onClick={() => logout()} rounded="md">
          Logout
        </MenuItem>
      </MenuList>
    </Menu>
  );
};

function generateTeams(email?: string, teams?: Team[]) {
  if (teams === undefined || teams.length === 0) {
    return null;
  }

  const menuItems = teams.map((team) => (
    <MenuItemOption
      key={team.id}
      value={team.id}
      fontWeight="semibold"
      rounded="md"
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
    >
      Personal Account
    </MenuItemOption>
  );

  return (
    <>
      <Text fontWeight="medium" mb="2">
        {email}
      </Text>
      <MenuOptionGroup defaultValue="personal">{menuItems}</MenuOptionGroup>
      <MenuDivider />
    </>
  );
}

async function logout() {
  try {
    await runPostRequest(`https://auth.${SERVICE_URL}/v1/logout`);
    clearLoginCookies();
  } catch (e) {
    alert(e);
  }
  window.location.href =
    location.hostname === "localhost"
      ? "http://localhost:8080"
      : `https://${SERVICE_URL}`;
}
