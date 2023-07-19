import { Flex, Stack, useColorMode, useColorModeValue } from "@chakra-ui/react";
import * as React from "react";
import { FiSettings, FiTrendingUp } from "react-icons/fi";
import { Paths } from "../routes";
import {
  getInviteCount,
  useApplicationContext,
  useLoggedIn,
} from "../context/UserInfoContext";
import {
  FaChartBar,
  FaImages,
  FaMoon,
  FaRegCalendarAlt,
  FaSun,
} from "react-icons/fa";
import { FaGear } from "react-icons/fa6";
import { RiLayoutMasonryFill } from "react-icons/ri";
import { CreateContentButton } from "./IconButtonSidebar/CreateContentButton";
import { SidebarItem } from "./SidebarItem";
import { SidebarGroup } from "./SidebarGroup";
import { useActionModal } from "../components/ActionDialog";
import { SwitchColorModeModal } from "../components/SwitchColorModeModal";
import { UserMenu } from "../components/UserMenu";
import { AccountMenuButton } from "./IconButtonSidebar/AccountMenuButton";

interface Props {
  clickAction?: () => void;
  openSpooferWindow: () => void;
  isDesktop: boolean;
}

export function Sidebar(props: Props) {
  const appContext = useApplicationContext();
  const inviteCount = getInviteCount(appContext);
  const { logoutUi } = useLoggedIn();
  const colorMode = useColorMode();

  const failedPostCount = appContext.context.reddit.post_stats.failed;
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
        onClick={() => props.clickAction?.()}
        isDesktop={props.isDesktop}
      />
      <Section id="posting" isDesktop={props.isDesktop} label="Posting">
        <SidebarItem
          onClick={() => props.clickAction?.()}
          location={Paths.ScheduledPosts}
          matchLocation={Paths.ScheduleBase}
          icon={<FaRegCalendarAlt />}
          asIcon={FaRegCalendarAlt}
          label="Schedule"
          isDesktop={props.isDesktop}
          badge={failedPostsBadge}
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
      </Section>
      <Section id="discovery" isDesktop={props.isDesktop} label="Discovery">
        <SidebarItem
          onClick={() => props.clickAction?.()}
          location={Paths.SubredditInsights}
          icon={<FiTrendingUp />}
          asIcon={FiTrendingUp}
          label="Subreddit Insights"
          isDesktop={props.isDesktop}
        />
        <SidebarItem
          onClick={() => props.clickAction?.()}
          location={Paths.Inspiration}
          icon={<RiLayoutMasonryFill />}
          asIcon={RiLayoutMasonryFill}
          label="Inspiration"
          isDesktop={props.isDesktop}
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
        onClick={() => {
          props.clickAction?.();
          pushModal(SwitchColorModeModal, {});
        }}
        icon={colorMode.colorMode === "light" ? <FaMoon /> : <FaSun />}
        asIcon={colorMode.colorMode === "light" ? FaMoon : FaSun}
        label="Color Mode"
        isDesktop={props.isDesktop}
      />
      <SidebarItem
        onClick={() => props.clickAction?.()}
        location={Paths.Settings}
        icon={<FaGear />}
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
      <UserMenu openSpooferWindow={props.openSpooferWindow} position="sidebar">
        <AccountMenuButton />
      </UserMenu>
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
