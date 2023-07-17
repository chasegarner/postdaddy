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
    label: "Scheduled",
    path: Paths.ScheduledPosts,
    icon: <FaClock />,
  },
  {
    label: "Published",
    path: Paths.CompletedPosts,
    icon: <FaCalendarCheck />,
  },
  // {
  //   label: "Calendar",
  //   path: Paths.Calendar,
  //   icon: <FaCalendar />,
  // },
  {
    label: "Failed",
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
      <Menu placement="bottom-start">
        <MenuButton
          as={Button}
          leftIcon={activeButton?.icon ?? <FaListUl />}
          rightIcon={<ChevronDownIcon />}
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
  const location = useLocation();

  return (
    <MenuItem
      onClick={() => {
        if (!active) {
          navigate(path + location.search);
        }
      }}
      {...buttonProps}
    >
      {children}
    </MenuItem>
  );
}
