import { ChevronDownIcon } from "@chakra-ui/icons";
import {
  Box,
  Button,
  Flex,
  Menu,
  MenuButton,
  MenuItem,
  MenuItemProps,
  MenuList,
  Portal,
} from "@chakra-ui/react";
import React from "react";
import {
  FaCalendarCheck,
  FaClock,
  FaExclamationTriangle,
  FaListUl,
} from "react-icons/fa";
import { useLocation, useNavigate } from "react-router-dom";
import { Paths } from "../../../routes";

const buttonData = [
  {
    label: "Scheduled Posts",
    path: Paths.ScheduledPosts,
    icon: <FaClock />,
  },
  {
    label: "Published Posts",
    path: Paths.CompletedPosts,
    icon: <FaCalendarCheck />,
  },
  // {
  //   label: "Calendar",
  //   path: Paths.Calendar,
  //   icon: <FaCalendar />,
  // },
  {
    label: "Needs Attention",
    path: Paths.FailedPosts,
    icon: <FaExclamationTriangle />,
  },
];

export function SwitchViewDropdown() {
  const currentLocation = useLocation();
  const activeButton = buttonData.find(
    (button) => currentLocation.pathname === button.path
  );

  return (
    <Menu>
      <MenuButton
        as={Button}
        leftIcon={activeButton?.icon ?? <FaListUl />}
        rightIcon={<ChevronDownIcon />}
        backgroundColor={"transparent"}
        borderColor={"chakra-border-color"}
        borderWidth="1px"
      >
        {activeButton?.label ?? "(empty)"}
      </MenuButton>
      <Portal>
        <MenuList>
          {buttonData.map((button) => (
            <NavItem
              key={button.label}
              icon={button.icon}
              path={button.path}
              active={currentLocation.pathname === button.path}
            >
              {button.label}
            </NavItem>
          ))}
        </MenuList>
      </Portal>
    </Menu>
  );
}

export function SwitchViewLabel() {
  const currentLocation = useLocation();
  const activeButton = buttonData.find(
    (button) => currentLocation.pathname === button.path
  );

  return (
    <Flex flex={1}>
      <Menu placement="bottom">
        <MenuButton
          as={Button}
          flex={1}
          pt="6"
          pb="6"
          leftIcon={activeButton?.icon ?? <FaListUl />}
          rightIcon={<ChevronDownIcon />}
          backgroundColor={"transparent"}
          borderColor={"chakra-border-color"}
          borderTopWidth={"0px"}
          borderLeftWidth={"0px"}
          borderRightWidth={"0px"}
          borderBottomWidth={"1px"}
          borderRadius={"none"}
        >
          {activeButton?.label ?? "(empty)"}
        </MenuButton>
        <Portal>
          <MenuList>
            {buttonData.map((button) => (
              <NavItem
                key={button.label}
                icon={button.icon}
                path={button.path}
                active={currentLocation.pathname === button.path}
              >
                {button.label}
              </NavItem>
            ))}
          </MenuList>
        </Portal>
      </Menu>
    </Flex>
  );
}

interface NavItemProps extends Omit<MenuItemProps, "onClick"> {
  path: Paths;
  active: boolean;
  children: React.ReactNode;
}

function NavItem(props: NavItemProps) {
  const { path, active, children, ...buttonProps } = props;
  const navigate = useNavigate();

  return (
    <MenuItem
      onClick={() => {
        if (!active) {
          navigate(path);
        }
      }}
      {...buttonProps}
    >
      {children}
    </MenuItem>
  );
}
