import React from "react";
import {
  Button,
  defineStyle,
  defineStyleConfig,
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
import { Paths } from "../routes";
import { SidebarLink } from "../components/SidebarLink";
import { FaFileCsv } from "react-icons/fa";
import { BsPencilSquare } from "react-icons/bs";

interface Props {
  hoverProps: Partial<IconButtonProps>;
  activeProps: Partial<IconButtonProps>;
}

const xl = defineStyle({
  fontSize: "xl",
  px: "6",
  h: "16",
  borderRadius: "md",
});

export const buttonTheme = defineStyleConfig({
  sizes: { xl },
});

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

  return (
    <Popover trigger="hover" placement="right" gutter={16}>
      <PopoverTrigger>{button}</PopoverTrigger>
      <Portal>
        <PopoverContent>
          <PopoverBody>
            <Stack>
              <SidebarLink location={Paths.CreatePost} icon={BsPencilSquare}>
                Create New Post
              </SidebarLink>
              <SidebarLink location={Paths.ImportPosts} icon={FaFileCsv}>
                Bulk Import Posts
              </SidebarLink>
            </Stack>
          </PopoverBody>
        </PopoverContent>
      </Portal>
    </Popover>
  );
}
