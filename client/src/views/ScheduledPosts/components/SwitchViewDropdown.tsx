import { ChevronDownIcon } from "@chakra-ui/icons";
import {
  Badge,
  Box,
  Button,
  Flex,
  Menu,
  MenuButton,
  MenuItem,
  MenuItemProps,
  MenuList,
  Portal,
  useColorModeValue,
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
import { useApplicationContext } from "../../../context/UserInfoContext";

const locationToButtonData: Partial<
  Record<Paths, { label: string; icon: React.ReactElement }>
> = {
  [Paths.ScheduledPosts]: {
    label: "Scheduled",
    icon: <FaClock />,
  },
  [Paths.CompletedPosts]: {
    label: "Published",
    icon: <FaCalendarCheck />,
  },
  [Paths.FailedPosts]: {
    label: "Failed",
    icon: <FaExclamationTriangle />,
  },
};

export function SwitchViewLabel() {
  const appContext = useApplicationContext();
  const currentLocation = useLocation();

  const badgeColor = useColorModeValue("red.500", "red.600");
  const failedPostCount = appContext.context.reddit.post_stats.failed;
  const failedPostLabel =
    failedPostCount > 0
      ? failedPostCount > 10
        ? "10+"
        : `${failedPostCount}`
      : undefined;

  const currentData = locationToButtonData[currentLocation.pathname as Paths];

  function buildNavItem(path: Paths, label?: string) {
    const data = locationToButtonData[path];
    return (
      <NavItem
        active={currentLocation.pathname === path}
        icon={data?.icon ?? <FaListUl />}
        label={label}
        path={path}
      >
        {data?.label ?? "(empty)"}
      </NavItem>
    );
  }

  return (
    <Flex flex={1}>
      <Menu placement="bottom-start">
        <MenuButton
          as={Button}
          leftIcon={currentData?.icon ?? <FaListUl />}
          overflow="visible"
          rightIcon={<ChevronDownIcon />}
        >
          {currentData?.label ?? "(empty)"}
          {currentLocation.pathname === Paths.FailedPosts &&
            failedPostLabel && (
              <FailedPostsBadge>{failedPostLabel}</FailedPostsBadge>
            )}
          {currentLocation.pathname !== Paths.FailedPosts &&
            failedPostCount > 0 && (
              <Box
                as="span"
                bg={badgeColor}
                borderRadius="full"
                boxSize="4"
                cursor="pointer"
                fontSize="2xs"
                fontWeight="extrabold"
                position="absolute"
                right="-4px"
                top="-4px"
                userSelect="none"
              />
            )}
        </MenuButton>
        <Portal>
          <MenuList>
            {buildNavItem(Paths.ScheduledPosts)}
            {buildNavItem(Paths.CompletedPosts)}
            {buildNavItem(Paths.FailedPosts, failedPostLabel)}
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
  label?: string;
}

function NavItem(props: NavItemProps) {
  const { path, active, label, children, ...buttonProps } = props;
  const navigate = useNavigate();
  const location = useLocation();

  const badgeColor = useColorModeValue("red.500", "red.600");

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
      {label && <FailedPostsBadge>{label}</FailedPostsBadge>}
    </MenuItem>
  );
}

function FailedPostsBadge(props: { children: React.ReactNode }) {
  const { children } = props;
  const badgeColor = useColorModeValue("red.500", "red.600");

  return (
    <Badge
      as="span"
      bg={badgeColor}
      colorScheme="red"
      display="inline"
      ml="2"
      py="0"
      size="sm"
      variant="solid"
    >
      {children}
    </Badge>
  );
}
