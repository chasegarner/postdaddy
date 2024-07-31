import React from "react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/base/Command";
import {
  FaChartBar,
  FaComments,
  FaCreditCard,
  FaFileCsv,
  FaImages,
  FaQuestionCircle,
  FaRegCalendarAlt,
  FaUsers,
} from "react-icons/fa";
import { FaGears } from "react-icons/fa6";
import { useHotkeys } from "react-hotkeys-hook";
import { useNavigate } from "react-router-dom";
import { Paths } from "@/routes";
import { BsPencilSquare } from "react-icons/bs";
import { FiTrendingUp } from "react-icons/fi";
import { RiLayoutMasonryFill } from "react-icons/ri";
import { Crisp } from "crisp-sdk-web";

export function CommandPalette() {
  const [commandPaletteOpen, setCommandPaletteOpen] = React.useState(false);

  const navigate = useNavigate();

  useHotkeys("meta+k", () => {
    console.log(`Open command palette: ${commandPaletteOpen}`);
    setCommandPaletteOpen(!commandPaletteOpen);
  });

  return (
    <CommandDialog
      open={commandPaletteOpen}
      onOpenChange={setCommandPaletteOpen}
      className="rounded-lg border shadow-md"
    >
      <CommandInput placeholder="Search..." />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>
        <CommandGroup heading="Create">
          <CommandItem
            onSelect={() => {
              navigate(Paths.CreatePost);
              setCommandPaletteOpen(false);
            }}
          >
            <BsPencilSquare className="mr-2 h-4 w-4" />
            <span>Create Post</span>
          </CommandItem>
          <CommandItem
            onSelect={() => {
              navigate(Paths.ImportPosts);
              setCommandPaletteOpen(false);
            }}
          >
            <FaFileCsv className="mr-2 h-4 w-4" />
            <span>Import Posts</span>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Navigation">
          <CommandItem
            onSelect={() => {
              navigate(Paths.ScheduledPosts);
              setCommandPaletteOpen(false);
            }}
          >
            <FaRegCalendarAlt className="mr-2 h-4 w-4" />
            <span>Schedule</span>
          </CommandItem>
          <CommandItem
            onSelect={() => {
              navigate(Paths.MyContent);
              setCommandPaletteOpen(false);
            }}
          >
            <FaImages className="mr-2 h-4 w-4" />
            <span>My Content</span>
          </CommandItem>
          <CommandItem
            onSelect={() => {
              navigate(Paths.PostAnalytics);
              setCommandPaletteOpen(false);
            }}
          >
            <FaChartBar className="mr-2 h-4 w-4" />
            <span>Post Analytics</span>
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading="Reddit Tools">
          <CommandItem
            onSelect={() => {
              navigate(Paths.SubredditInsights);
              setCommandPaletteOpen(false);
            }}
          >
            <FiTrendingUp className="mr-2 h-4 w-4" />
            <span>Subreddit Insights</span>
          </CommandItem>
          <CommandItem
            onSelect={() => {
              navigate(Paths.Inspiration);
              setCommandPaletteOpen(false);
            }}
          >
            <RiLayoutMasonryFill className="mr-2 h-4 w-4" />
            <span>Inspiration</span>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Account and Preferences">
          <CommandItem
            onSelect={() => {
              navigate(Paths.Settings);
              setCommandPaletteOpen(false);
            }}
          >
            <FaGears className="mr-2 h-4 w-4" />
            <span>Settings</span>
          </CommandItem>
          <CommandItem
            onSelect={() => {
              navigate(Paths.ConnectedAccounts);
              setCommandPaletteOpen(false);
            }}
          >
            <FaUsers className="mr-2 h-4 w-4" />
            <span>Social Accounts</span>
          </CommandItem>
          <CommandItem
            onSelect={() => {
              navigate(Paths.Subscription);
              setCommandPaletteOpen(false);
            }}
          >
            <FaCreditCard className="mr-2 h-4 w-4" />
            <span>Manage Subscription</span>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Support">
          <CommandItem
            onSelect={() => {
              setCommandPaletteOpen(false);
              window.open("https://help.postdaddy.com/", "_blank");
            }}
          >
            <FaQuestionCircle className="mr-2 h-4 w-4" />
            <span>Help</span>
          </CommandItem>
          <CommandItem
            onSelect={() => {
              Crisp.chat.open();
              setCommandPaletteOpen(false);
            }}
          >
            <FaComments className="mr-2 h-4 w-4" />
            <span>Open Chat</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
