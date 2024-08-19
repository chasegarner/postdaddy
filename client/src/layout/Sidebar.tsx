import { Flex, Stack, useColorMode, useColorModeValue } from "@chakra-ui/react";
import * as React from "react";
import { FiSettings, FiTrendingUp } from "react-icons/fi";
import { HelpPaths, Paths } from "@/routes";
import {
  getInviteCount,
  useApplicationData,
} from "@/context/ApplicationStateContext";
import {
  FaChartBar,
  FaImages,
  FaMoon,
  FaQuestionCircle,
  FaRegCalendarAlt,
  FaSun,
} from "react-icons/fa";
import { FaGear } from "react-icons/fa6";
import { RiLayoutMasonryFill } from "react-icons/ri";
import { CreateContentButton } from "./IconButtonSidebar/CreateContentButton";
import { SidebarItem } from "./SidebarItem";
import { SidebarGroup } from "./SidebarGroup";
import { useActionModal } from "@/components/ActionDialog";
import { SwitchColorModeModal } from "@/components/SwitchColorModeModal";
import { UserMenu } from "@/components/UserMenu";
import { AccountMenuButton } from "./IconButtonSidebar/AccountMenuButton";

interface Props {
  clickAction?: () => void;
  openSpooferWindow: () => void;
  isDesktop: boolean;
}

export function Sidebar(props: Props) {
  const appData = useApplicationData();
  const inviteCount = getInviteCount(appData);
  const colorMode = useColorMode();

  const failedPostCount = appData.context.reddit.post_stats.failed;
  const failedPostsBadge =
    failedPostCount > 0
      ? failedPostCount > 10
        ? "10+"
        : `${failedPostCount}`
      : undefined;

  const { pushModal } = useActionModal();

  const topSidebarContent = (
    <>
      <CreateContentButton
        isDesktop={props.isDesktop}
        onClick={() => props.clickAction?.()}
      />
      <Section id="posting" isDesktop={props.isDesktop} label="Posting">
        <SidebarItem
          asIcon={FaRegCalendarAlt}
          badge={failedPostsBadge}
          icon={<FaRegCalendarAlt />}
          isDesktop={props.isDesktop}
          label="Schedule"
          location={Paths.ScheduledPosts}
          matchLocation={Paths.ScheduleBase}
          onClick={() => props.clickAction?.()}
        />
        <SidebarItem
          asIcon={FaImages}
          icon={<FaImages />}
          isDesktop={props.isDesktop}
          label="My Content"
          location={Paths.MyContent}
          onClick={() => props.clickAction?.()}
        />
        <SidebarItem
          asIcon={FaChartBar}
          icon={<FaChartBar />}
          isDesktop={props.isDesktop}
          label="Post Analytics"
          location={Paths.PostAnalytics}
          onClick={() => props.clickAction?.()}
        />
      </Section>
      <Section id="discovery" isDesktop={props.isDesktop} label="Discovery">
        <SidebarItem
          asIcon={FiTrendingUp}
          icon={<FiTrendingUp />}
          isDesktop={props.isDesktop}
          label="Subreddit Insights"
          location={Paths.SubredditInsights}
          onClick={() => props.clickAction?.()}
        />
        <SidebarItem
          asIcon={RiLayoutMasonryFill}
          icon={<RiLayoutMasonryFill />}
          isDesktop={props.isDesktop}
          label="Inspiration"
          location={Paths.Inspiration}
          onClick={() => props.clickAction?.()}
        />
      </Section>
    </>
  );
  const bottomSidebarContent = (
    <>
      {/* <SidebarItem
        icon={<FaRegBell />}
        asIcon={FaRegBell}
        label="Notifications"
        isDesktop={props.isDesktop}
      /> */}
      <SidebarItem
        asIcon={colorMode.colorMode === "light" ? FaMoon : FaSun}
        icon={colorMode.colorMode === "light" ? <FaMoon /> : <FaSun />}
        isDesktop={props.isDesktop}
        label="Color Mode"
        onClick={() => {
          props.clickAction?.();
          pushModal(SwitchColorModeModal, {});
        }}
      />
      <SidebarItem
        asIcon={FiSettings}
        badge={inviteCount === 0 ? undefined : `${inviteCount}`}
        icon={<FaGear />}
        isDesktop={props.isDesktop}
        label="Settings"
        location={Paths.Settings}
        onClick={() => props.clickAction?.()}
      />
      <SidebarItem
        asIcon={FiSettings}
        icon={<FaQuestionCircle />}
        isDesktop={props.isDesktop}
        label="Help"
        onClick={() => {
          window.open(HelpPaths.Home, "_blank");
          props.clickAction?.();
        }}
      />
      {/* {isTeamSelected() && isTeamAdmin(applicationData) && (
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
      <UserMenu openSpooferWindow={props.openSpooferWindow} position="sidebar">
        <AccountMenuButton />
      </UserMenu>
    </>
  );
  return (
    <>
      {props.isDesktop && (
        <DesktopLayout
          bottomContent={bottomSidebarContent}
          topContent={topSidebarContent}
        />
      )}
      {!props.isDesktop && <MobileLayout topContent={topSidebarContent} />}
    </>
  );
}

interface LayoutProps {
  topContent: React.ReactNode;
  bottomContent?: React.ReactNode;
}

function DesktopLayout(props: LayoutProps) {
  return (
    <Flex
      bg={useColorModeValue("bg-accent", "blue.900")}
      color="on-accent"
      flex="1"
      maxW="72px"
      overflowY="auto"
      px="0"
      py="4"
    >
      <Stack justify="space-between" spacing="1" width="100%">
        <Stack align="center" spacing="2">
          {props.topContent}
        </Stack>
        <Stack shouldWrapChildren spacing={{ base: "5", sm: "6" }} width="100%">
          <Stack align="center" spacing="1" width="100%">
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
      bg={useColorModeValue("bg-accent", "blue.900")}
      color="on-accent"
      flex="1"
      maxW={{ base: "full", sm: "xs" }}
      overflowY="auto"
      px={{ base: "4", sm: "6" }}
      py={{ base: "6", sm: "8" }}
    >
      <Stack justify="space-between" spacing="1" width="100%">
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
    return props.children;
  }
  return (
    <SidebarGroup id={props.id} label={props.label}>
      {props.children}
    </SidebarGroup>
  );
}
