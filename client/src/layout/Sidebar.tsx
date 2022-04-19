import { Icon } from "@chakra-ui/icons";
import {
  Box,
  Button,
  Divider,
  Flex,
  HStack,
  Progress,
  Stack,
  Text,
  useDisclosure,
} from "@chakra-ui/react";
import * as React from "react";
import {
  BsChatDotsFill,
  BsClockFill,
  BsFillBugFill,
  BsFillExclamationTriangleFill,
  BsFillInboxesFill,
  BsPencilSquare,
  BsQuestionCircleFill,
} from "react-icons/bs";
import {
  FiBarChart2,
  FiBookmark,
  FiCheckSquare,
  FiHelpCircle,
  FiHome,
  FiSearch,
  FiSettings,
  FiUsers,
} from "react-icons/fi";
import { Link, useLocation } from "react-router-dom";
import FeedbackDialog, { BugReportingDialog } from "../FeedbackDialog";
import { SidebarLink } from "../components/SidebarLink";
import { AccountSwitcher } from "./AccountSwitcher";
import { NavButton } from "./NavButton";
import { Paths } from "../routes";

interface SidebarProps {
  clickAction?: () => void;
}

export const Sidebar = (props: SidebarProps) => {
  const feedbackState = useDisclosure();
  const bugReportModalState = useDisclosure();
  const hoverProps = { color: "blue.700", bg: "white" };
  const currentLocation = useLocation();
  const activeProps =
    currentLocation.pathname === Paths.CreatePost ? hoverProps : {};
  return (
    <Flex
      flex="1"
      bg="bg-accent"
      color="on-accent"
      overflowY="auto"
      maxW={{ base: "full", sm: "xs" }}
      py={{ base: "6", sm: "8" }}
      px={{ base: "4", sm: "6" }}
    >
      <Stack width={"100%"} justify="space-between" spacing="1">
        <Stack spacing={{ base: "5", sm: "6" }} shouldWrapChildren>
          <Button
            as={Link}
            to={Paths.CreatePost}
            size={"md"}
            leftIcon={<BsPencilSquare />}
            color="white"
            width={"100%"}
            variant="outline"
            onClick={() => props.clickAction?.()}
            _hover={hoverProps}
            {...activeProps}
          >
            Create a Post
          </Button>
          <Stack spacing="1">
            <SidebarLink
              onClick={() => props.clickAction?.()}
              location={Paths.ScheduledPosts}
              icon={BsClockFill}
            >
              Scheduled Posts
            </SidebarLink>
            <SidebarLink
              onClick={() => props.clickAction?.()}
              location={Paths.CompletedPosts}
              icon={BsFillInboxesFill}
            >
              Completed Posts
            </SidebarLink>
            {false && (
              <SidebarLink
                onClick={() => props.clickAction?.()}
                location="/issues"
                icon={BsFillExclamationTriangleFill}
              >
                Attention Required
              </SidebarLink>
            )}
          </Stack>
        </Stack>
        <Stack spacing={{ base: "5", sm: "6" }}>
          <Stack spacing="1">
            <SidebarLink
              onClick={() => bugReportModalState.onOpen()}
              icon={BsFillBugFill}
            >
              Report a Bug
            </SidebarLink>
            <SidebarLink
              onClick={() => feedbackState.onOpen()}
              icon={BsChatDotsFill}
            >
              Request a Feature
            </SidebarLink>
          </Stack>
          <Divider borderColor={"gray.300"}></Divider>
          <Stack spacing="1">
            <SidebarLink
              onClick={() => props.clickAction?.()}
              location={Paths.Settings}
              icon={FiSettings}
            >
              Settings
            </SidebarLink>
            <SidebarLink
              onClick={() => props.clickAction?.()}
              location="/support"
              icon={BsQuestionCircleFill}
            >
              Help &amp; Support
            </SidebarLink>
          </Stack>
          {/* <Box bg="bg-accent-subtle" px="4" py="5" borderRadius="lg">
            <Stack spacing="4">
              <Stack spacing="1">
                <Text fontSize="sm" fontWeight="medium">
                  Almost there
                </Text>
                <Text fontSize="sm" color="on-accent-muted">
                  Fill in some more information about you and your person.
                </Text>
              </Stack>
              <Progress
                value={80}
                size="sm"
                variant="on-accent"
                aria-label="Profile Update Progress"
              />
              <HStack spacing="3">
                <Button
                  variant="link-on-accent"
                  size="sm"
                  color="on-accent-muted"
                >
                  Dismiss
                </Button>
                <Button variant="link-on-accent" size="sm">
                  Update profile
                </Button>
              </HStack>
            </Stack>
          </Box> */}
          <AccountSwitcher></AccountSwitcher>
        </Stack>
      </Stack>
      <FeedbackDialog
        isOpen={feedbackState.isOpen}
        onClose={feedbackState.onClose}
      ></FeedbackDialog>
      <BugReportingDialog
        isOpen={bugReportModalState.isOpen}
        onClose={bugReportModalState.onClose}
      ></BugReportingDialog>
    </Flex>
  );
};
