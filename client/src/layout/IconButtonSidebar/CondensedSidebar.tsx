import {
  Flex,
  Stack,
  useColorModeValue,
  useDisclosure,
} from "@chakra-ui/react";
import * as React from "react";
import {
  FiHelpCircle,
  FiLogOut,
  FiMoon,
  FiSettings,
  FiTrendingUp,
  FiUsers,
} from "react-icons/fi";
import { useLocation } from "react-router-dom";
import { SupportDialog } from "../../FeedbackDialog";
import { LinkSidebarButton } from "./LinkSidebarButton";
import { Paths } from "../../routes";
import { getInviteCount, useUserInfo } from "../../context/UserInfoContext";
import { logout } from "../../api/logout";
import { isTeamAdmin, isTeamSelected } from "../../team";
import { CondensedAccountSwitcher } from "../../components/CondensedAccountSwitcher";
import { CreateContentButton } from "./CreateContentButton";
import { FaChartBar, FaRegCalendarAlt } from "react-icons/fa";
import { RiLayoutMasonryFill } from "react-icons/ri";

interface SidebarProps {
  setLoggedIn: (newValue: boolean) => void;
  clickAction?: () => void;
  openSpooferWindow: () => void;
}

export const CondensedSidebar = (props: SidebarProps) => {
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
      maxW={"72px"}
      py="4"
      px="0"
    >
      <Stack width={"100%"} justify="space-between" spacing="1">
        <Stack align={"center"} spacing="2" shouldWrapChildren>
          <CreateContentButton
            activeProps={activeProps}
            hoverProps={hoverProps}
          />
          <LinkSidebarButton
            aria-label=""
            onClick={() => props.clickAction?.()}
            location={Paths.ScheduledPosts}
            icon={<FaRegCalendarAlt />}
            hoverText="Schedule"
          />
          <LinkSidebarButton
            aria-label=""
            onClick={() => props.clickAction?.()}
            location={Paths.PostAnalytics}
            icon={<FaChartBar />}
            hoverText="Post Analytics"
          />
          <LinkSidebarButton
            aria-label=""
            onClick={() => props.clickAction?.()}
            location={Paths.SubredditInsights}
            icon={<FiTrendingUp />}
            hoverText="Reddit Trends"
          />
          <LinkSidebarButton
            aria-label=""
            onClick={() => props.clickAction?.()}
            location={Paths.Inspiration}
            icon={<RiLayoutMasonryFill />}
            hoverText="Content Inspiration"
          />
          {/* <SidebarButton
            onClick={() => props.clickAction?.()}
            location={Paths.CreatorInsights}
            icon={<FaList />}
            hoverText="Subreddits and Verification"
          /> */}
          {/* <SidebarButton
              onClick={() => props.clickAction?.()}
              location="/support"
              icon={BsQuestionCircleFill}
            >
              Help &amp; Support
            </SidebarButton> */}
        </Stack>
        <Stack
          width={"100%"}
          spacing={{ base: "5", sm: "6" }}
          shouldWrapChildren
        >
          <Stack width={"100%"} align="center" spacing="1" shouldWrapChildren>
            <LinkSidebarButton
              aria-label=""
              onClick={() => feedbackState.onOpen()}
              icon={<FiHelpCircle />}
              hoverText="Contact Support"
            />
            <LinkSidebarButton
              aria-label=""
              onClick={() => {}}
              icon={<FiMoon />}
              hoverText="Color Mode"
            />
            <LinkSidebarButton
              aria-label=""
              onClick={() => props.clickAction?.()}
              location={Paths.Settings}
              icon={<FiSettings />}
              badge={inviteCount === 0 ? undefined : `${inviteCount}`}
              hoverText="Settings"
            />
            {isTeamSelected() && isTeamAdmin(userInfo) && (
              <LinkSidebarButton
                aria-label=""
                onClick={() => props.clickAction?.()}
                location={Paths.ManageTeam}
                icon={<FiUsers />}
                badge={inviteCount === 0 ? undefined : `${inviteCount}`}
                hoverText="Manage Team"
              />
            )}
            <LinkSidebarButton
              aria-label=""
              onClick={() => {
                props.setLoggedIn(false);
                logout();
              }}
              icon={<FiLogOut />}
              hoverText="Logout"
            />
          </Stack>
          {/* <CondensedAccountSwitcher
            closeSidebar={() => props.clickAction?.()}
            openSpooferWindow={props.openSpooferWindow}
          /> */}
        </Stack>
      </Stack>
      <SupportDialog
        isOpen={feedbackState.isOpen}
        onClose={feedbackState.onClose}
      ></SupportDialog>
    </Flex>
  );
};
