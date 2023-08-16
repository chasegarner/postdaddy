import React from "react";
import {
  IconButton,
  Popover,
  PopoverBody,
  PopoverContent,
  PopoverTrigger,
  Portal,
  Stack,
  useColorModeValue,
} from "@chakra-ui/react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Paths } from "../../routes";
import { SidebarLink } from "../../components/SidebarLink";
import { FaFileCsv } from "react-icons/fa";
import { BsPencilSquare } from "react-icons/bs";
import { SidebarGroup } from "../SidebarGroup";

interface Props {
  isDesktop: boolean;
  onClick?: () => void;
}

const createPages = new Set([Paths.CreatePost, Paths.ImportPosts]);

export function CreateContentButton(props: Props) {
  const currentLocation = useLocation();
  const hoverProps = { color: "blue.700", bg: "white" };
  const activeProps = createPages.has(currentLocation.pathname as Paths)
    ? hoverProps
    : {};

  const navigate = useNavigate();

  const button = (
    <IconButton
      _hover={hoverProps}
      aria-label="Create content"
      bg={useColorModeValue("bg-accent", "blue.900")}
      color="white"
      fontSize={24}
      icon={<BsPencilSquare />}
      onClick={() => navigate(Paths.CreatePost)}
      rounded="full"
      size="xl"
      transition="background .1s ease-out"
      variant="outline"
      {...activeProps}
    >
      Create a Post
    </IconButton>
  );
  const links = (
    <>
      <SidebarLink
        icon={BsPencilSquare}
        location={Paths.CreatePost}
        onClick={() => props.onClick?.()}
      >
        Create Post
      </SidebarLink>
      <SidebarLink
        icon={FaFileCsv}
        location={Paths.ImportPosts}
        onClick={() => props.onClick?.()}
      >
        Import Posts
      </SidebarLink>
    </>
  );

  const popoverBackgroundColor = useColorModeValue("bg-accent", "blue.900");

  if (!props.isDesktop) {
    return (
      <SidebarGroup id="create" label="Create Posts">
        {links}
      </SidebarGroup>
    );
  }

  return (
    <Popover gutter={16} placement="right" trigger="hover">
      <PopoverTrigger>{button}</PopoverTrigger>
      <Portal>
        <PopoverContent>
          <PopoverBody backgroundColor={popoverBackgroundColor}>
            <Stack>{links}</Stack>
          </PopoverBody>
        </PopoverContent>
      </Portal>
    </Popover>
  );
}
