import {
  Flex,
  Portal,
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
} from "react-icons/fi";
import { useLocation } from "react-router-dom";
import { Paths } from "../routes";
import {
  getInviteCount,
  useApplicationContext,
} from "../context/UserInfoContext";
import { logout } from "../api/logout";
import { FaChartBar, FaImages, FaRegCalendarAlt } from "react-icons/fa";
import { RiLayoutMasonryFill } from "react-icons/ri";
import { CreateContentButton } from "./IconButtonSidebar/CreateContentButton";
import { SupportDialog } from "../FeedbackDialog";
import { SidebarItem } from "./SidebarItem";
import { SidebarGroup } from "./SidebarGroup";
import { useActionModal } from "../components/ActionDialog";
import { SwitchColorModeModal } from "../components/SwitchColorModeModal";

interface Props {
  setLoggedIn: (newValue: boolean) => void;
  clickAction?: () => void;
  openSpooferWindow: () => void;
  isDesktop: boolean;
}

export function Sidebar(props: Props) {
  const appContext = useApplicationContext();
  const feedbackState = useDisclosure();
  const hoverProps = { color: "blue.700", bg: "white" };
  const currentLocation = useLocation();
  const activeProps =
    currentLocation.pathname === Paths.CreatePost ? hoverProps : {};

  const inviteCount = getInviteCount(appContext);

  const { pushModal } = useActionModal();

  const topSidebarContent = (
    <>
      <CreateContentButton
        onClick={() => props.clickAction?.()}
        activeProps={activeProps}
        hoverProps={hoverProps}
        isDesktop={props.isDesktop}
      />
      <Section
        id="tools"
        isDesktop={props.isDesktop}
        label="Schedule and Tools"
      >
        <SidebarItem
          onClick={() => props.clickAction?.()}
          location={Paths.ScheduledPosts}
          icon={<FaRegCalendarAlt />}
          asIcon={FaRegCalendarAlt}
          label="Schedule"
          isDesktop={props.isDesktop}
        />
        <SidebarItem
          onClick={() => props.clickAction?.()}
          location={Paths.MyContent}
          icon={<FaImages />}
          asIcon={FaImages}
          label="My Content"
          isDesktop={props.isDesktop}
        />
        <SidebarItem
          onClick={() => props.clickAction?.()}
          location={Paths.PostAnalytics}
          icon={<FaChartBar />}
          asIcon={FaChartBar}
          label="Post Analytics"
          isDesktop={props.isDesktop}
        />
        <SidebarItem
          onClick={() => props.clickAction?.()}
          location={Paths.SubredditInsights}
          icon={<FiTrendingUp />}
          asIcon={FiTrendingUp}
          label="Reddit Trends"
          isDesktop={props.isDesktop}
        />
        <SidebarItem
          onClick={() => props.clickAction?.()}
          location={Paths.Inspiration}
          icon={<RiLayoutMasonryFill />}
          asIcon={RiLayoutMasonryFill}
          label="Content Inspiration"
          isDesktop={props.isDesktop}
        />
      </Section>
    </>
  );

  const bottomSidebarContent = (
    <>
      <SidebarItem
        onClick={() => feedbackState.onOpen()}
        icon={<FiHelpCircle />}
        asIcon={FiHelpCircle}
        label="Contact Support"
        isDesktop={props.isDesktop}
      />
      <SidebarItem
        onClick={() => pushModal(SwitchColorModeModal, {})}
        icon={<FiMoon />}
        asIcon={FiMoon}
        label="Color Mode"
        isDesktop={props.isDesktop}
      />
      <SidebarItem
        onClick={() => props.clickAction?.()}
        location={Paths.Settings}
        icon={<FiSettings />}
        asIcon={FiSettings}
        badge={inviteCount === 0 ? undefined : `${inviteCount}`}
        label="Settings"
        isDesktop={props.isDesktop}
      />
      {/* {isTeamSelected() && isTeamAdmin(userInfo) && (
        <SidebarItem
          onClick={() => props.clickAction?.()}
          location={Paths.ManageTeam}
          icon={<FiUsers />}
          asIcon={FiUsers}
          badge={inviteCount === 0 ? undefined : `${inviteCount}`}
          label="Manage Team"
          isDesktop={props.isDesktop}
        />
      )} */}
      <SidebarItem
        onClick={() => {
          props.setLoggedIn(false);
          logout();
        }}
        icon={<FiLogOut />}
        asIcon={FiLogOut}
        label="Logout"
        isDesktop={props.isDesktop}
      />
    </>
  );

  return (
    <>
      {props.isDesktop && (
        <DesktopLayout
          topContent={topSidebarContent}
          bottomContent={bottomSidebarContent}
        />
      )}
      {!props.isDesktop && (
        <MobileLayout
          topContent={topSidebarContent}
          bottomContent={bottomSidebarContent}
        />
      )}
      <Portal>
        <SupportDialog
          isOpen={feedbackState.isOpen}
          onClose={feedbackState.onClose}
        />
      </Portal>
    </>
  );
}

interface LayoutProps {
  topContent: React.ReactNode;
  bottomContent: React.ReactNode;
}

function DesktopLayout(props: LayoutProps) {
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
        <Stack align={"center"} spacing="2">
          {props.topContent}
        </Stack>
        <Stack
          width={"100%"}
          spacing={{ base: "5", sm: "6" }}
          shouldWrapChildren
        >
          <Stack width={"100%"} align="center" spacing="1">
            {props.bottomContent}
          </Stack>
        </Stack>
      </Stack>
    </Flex>
  );
}

function MobileLayout(props: LayoutProps) {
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
        <Stack spacing={{ base: "5", sm: "6" }}>{props.topContent}</Stack>
        <Stack spacing={{ base: "5", sm: "6" }}>
          <Stack spacing="1">{props.bottomContent}</Stack>
        </Stack>
      </Stack>
    </Flex>
  );
}

interface SectionProps {
  isDesktop: boolean;
  children: React.ReactNode;
  id: string;
  label: string;
}

function Section(props: SectionProps) {
  if (props.isDesktop) {
    return <>{props.children}</>;
  }
  return (
    <SidebarGroup id={props.id} label={props.label}>
      {props.children}
    </SidebarGroup>
  );
}
