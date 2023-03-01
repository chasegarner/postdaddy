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
import { Link } from "react-router-dom";
import { Paths } from "../../routes";
import { SidebarLink } from "../../components/SidebarLink";
import { FaFileCsv } from "react-icons/fa";
import { BsPencilSquare } from "react-icons/bs";
import { SidebarGroup } from "../SidebarGroup";

interface Props {
  hoverProps: Partial<IconButtonProps>;
  activeProps: Partial<IconButtonProps>;
  isDesktop: boolean;
  onClick?: () => void;
}

export function CreateContentButton(props: Props) {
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
      _hover={props.hoverProps}
      {...props.activeProps}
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
        <Box position={"relative"} zIndex={5000}>
          <PopoverContent>
            <PopoverBody>
              <Stack>{links}</Stack>
            </PopoverBody>
          </PopoverContent>
        </Box>
      </Portal>
    </Popover>
  );
}
