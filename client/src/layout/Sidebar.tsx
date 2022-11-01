import {
  Button,
  Divider,
  Flex,
  Stack,
  useColorModeValue,
  useDisclosure,
} from "@chakra-ui/react";
import * as React from "react";
import {
  BsChatDotsFill,
  BsChatRightTextFill,
  BsClockFill,
  BsCloudUploadFill,
  BsFillCalendarWeekFill,
  BsFillExclamationTriangleFill,
  BsFillGrid3X3GapFill,
  BsFillInboxesFill,
  BsFillPeopleFill,
  BsPencilSquare,
} from "react-icons/bs";
import { FaArrowUp } from "react-icons/fa";
import { FiLogOut, FiSettings, FiUsers } from "react-icons/fi";
import { Link, useLocation } from "react-router-dom";
import { SupportDialog } from "../FeedbackDialog";
import { SidebarLink } from "../components/SidebarLink";
import { AccountSwitcher } from "../components/AccountSwitcher";
import { Paths } from "../routes";
import { SidebarGroup } from "./SidebarGroup";
import { UsageBox } from "../components/UsageBox";
import { getInviteCount, useUserInfo } from "../context/UserInfoContext";
import { logout } from "../api/logout";
import { isTeamAdmin, isTeamSelected } from "../team";

interface SidebarProps {
  setLoggedIn: (newValue: boolean) => void;
  clickAction?: () => void;
  openSpooferWindow: () => void;
}

export const Sidebar = (props: SidebarProps) => {
  const userInfo = useUserInfo();
  const feedbackState = useDisclosure();
  const hoverProps = { color: "blue.700", bg: "white" };
  const currentLocation = useLocation();
  const activeProps =
    currentLocation.pathname === Paths.CreatePost ? hoverProps : {};

  const inviteCount = getInviteCount(userInfo.state);

  return (
    <Flex
      flex="1"
      bg={useColorModeValue("bg-accent", "blue.900")}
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
            bg={useColorModeValue("bg-accent", "blue.900")}
            width={"100%"}
            variant="outline"
            onClick={() => props.clickAction?.()}
            _hover={hoverProps}
            {...activeProps}
          >
            Create a Post
          </Button>
          {userInfo.state.currentPlan.postFailureCount !== undefined &&
            userInfo.state.currentPlan.postFailureCount !== "0" && (
              <Stack>
                <SidebarLink
                  onClick={() => props.clickAction?.()}
                  location={Paths.FailedPosts}
                  icon={BsFillExclamationTriangleFill}
                  badge={userInfo.state.currentPlan.postFailureCount}
                >
                  Needs Attention
                </SidebarLink>
              </Stack>
            )}
          <SidebarGroup id="sidebar-views" label="Views">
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
            <SidebarLink
              onClick={() => props.clickAction?.()}
              location={Paths.Calendar}
              icon={BsFillCalendarWeekFill}
            >
              Post Calendar
            </SidebarLink>
          </SidebarGroup>
          <SidebarGroup
            id="sidebar-analytics"
            label="Research & Analytics"
            isCollapsable
            startOpen
          >
            <SidebarLink
              onClick={() => props.clickAction?.()}
              location={Paths.SubredditInsights}
              icon={BsFillGrid3X3GapFill}
            >
              Subreddit Insights
            </SidebarLink>
            <SidebarLink
              onClick={() => props.clickAction?.()}
              location={Paths.CreatorInsights}
              icon={BsFillPeopleFill}
            >
              Creator Insights
            </SidebarLink>
          </SidebarGroup>
          <SidebarGroup
            id="sidebar-tools"
            label="Tools"
            isCollapsable
            startOpen
          >
            <SidebarLink
              onClick={() => props.clickAction?.()}
              location={Paths.ImportPosts}
              icon={BsCloudUploadFill}
            >
              Bulk Scheduler
            </SidebarLink>
            <SidebarLink
              onClick={() => props.clickAction?.()}
              location={Paths.AutoResponder}
              icon={BsChatRightTextFill}
              isDisabled={true}
            >
              Auto-Responder
            </SidebarLink>
          </SidebarGroup>
          <SidebarGroup
            id="sidebar-support"
            label="Support"
            isCollapsable
            startOpen
          >
            {/* <SidebarLink
              onClick={() => props.clickAction?.()}
              location="/support"
              icon={BsQuestionCircleFill}
            >
              Help &amp; Support
            </SidebarLink> */}
            <SidebarLink
              onClick={() => feedbackState.onOpen()}
              icon={BsChatDotsFill}
            >
              Contact Support
            </SidebarLink>
          </SidebarGroup>
          {userInfo.state.currentPlan.planType === "none" && (
            <Button
              as={Link}
              to={Paths.Subscription}
              size={"md"}
              leftIcon={<FaArrowUp />}
              width={"100%"}
              variant="solid"
              onClick={() => props.clickAction?.()}
              colorScheme="purple"
            >
              Upgrade Plan
            </Button>
          )}
        </Stack>
        {false && <UsageBox />}
        <Stack spacing={{ base: "5", sm: "6" }}>
          <Divider borderColor={"gray.300"}></Divider>
          <Stack spacing="1">
            <SidebarLink
              onClick={() => props.clickAction?.()}
              location={Paths.Settings}
              icon={FiSettings}
              badge={inviteCount === 0 ? undefined : `${inviteCount}`}
            >
              Settings
            </SidebarLink>
            {isTeamSelected() && isTeamAdmin(userInfo) && (
              <SidebarLink
                onClick={() => props.clickAction?.()}
                location={Paths.ManageTeam}
                icon={FiUsers}
                badge={inviteCount === 0 ? undefined : `${inviteCount}`}
              >
                Team Administration
              </SidebarLink>
            )}
            <SidebarLink
              onClick={() => {
                props.setLoggedIn(false);
                logout();
              }}
              icon={FiLogOut}
            >
              Logout
            </SidebarLink>
          </Stack>
          <AccountSwitcher
            closeSidebar={() => props.clickAction?.()}
            openSpooferWindow={props.openSpooferWindow}
          />
        </Stack>
      </Stack>
      <SupportDialog
        isOpen={feedbackState.isOpen}
        onClose={feedbackState.onClose}
      ></SupportDialog>
    </Flex>
  );
};
