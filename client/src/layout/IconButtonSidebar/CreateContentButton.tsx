import React from "react";
import {
  Box,
  IconButton,
  IconButtonProps,
  Popover,
  PopoverBody,
  PopoverContent,
  PopoverTrigger,
  Portal,
  Stack,
  useColorModeValue,
} from "@chakra-ui/react";
import { Link, useLocation } from "react-router-dom";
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

  const button = (
    <IconButton
      aria-label="Create content"
      as={Link}
      to={Paths.CreatePost}
      rounded="full"
      size={"xl"}
      icon={<BsPencilSquare />}
      color="white"
      bg={useColorModeValue("bg-accent", "blue.900")}
      variant="outline"
      transition="background .1s ease-out"
      fontSize={24}
      _hover={hoverProps}
      {...activeProps}
    >
      Create a Post
    </IconButton>
  );

  const links = (
    <>
      <SidebarLink
        onClick={() => props.onClick?.()}
        location={Paths.CreatePost}
        icon={BsPencilSquare}
      >
        Create New Post
      </SidebarLink>
      <SidebarLink
        onClick={() => props.onClick?.()}
        location={Paths.ImportPosts}
        icon={FaFileCsv}
      >
        Bulk Import Posts
      </SidebarLink>
    </>
  );

  if (!props.isDesktop) {
    return (
      <SidebarGroup id="create" label="Create Posts">
        {links}
      </SidebarGroup>
    );
  }

  return (
    <Popover trigger="hover" placement="right" gutter={16}>
      <PopoverTrigger>{button}</PopoverTrigger>
      <Portal>
        <Box position={"absolute"} zIndex={5000}>
          <PopoverContent>
            <PopoverBody
              backgroundColor={useColorModeValue("bg-accent", "blue.900")}
            >
              <Stack>{links}</Stack>
            </PopoverBody>
          </PopoverContent>
        </Box>
      </Portal>
    </Popover>
  );
}
