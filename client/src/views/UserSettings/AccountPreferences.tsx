import {
  Badge,
  HStack,
  Select,
  Spinner,
  Stack,
  StackDivider,
  StackProps,
  Switch,
  Text,
  useToast,
} from "@chakra-ui/react";
import * as React from "react";
import { updateSettings } from "../../api/settings";
import { Card } from "../../components/Card";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import {
  useContextDispatch,
  useApplicationContext,
} from "../../context/UserInfoContext";
import {
  AllSettings,
  ContentSettings,
  TimeSettings,
} from "../../model/app-context";
import { HeadingGroup } from "./HeadingGroup";
import { getLoadStateReducer, Setting, State } from "./model";
import { useIsDesktop } from "../../hooks/desktop";

function generateTimezones() {
  // @ts-ignore
  const svo: any = Intl.supportedValuesOf;
  return svo("timeZone").map((zone: string) => {
    return {
      label: zone,
      value: zone,
    };
  });
}

const timeSettings: Setting<TimeSettings>[] = [
  {
    displayName: "Timezone",
    description:
      "Default timezone used for all post scheduling and data display.",
    type: "select",
    defaultValue: undefined,
    internalName: "timezone",
    options: [
      {
        label: `Auto-Detect (${
          Intl.DateTimeFormat().resolvedOptions().timeZone
        })`,
        value: undefined,
      },
      ...generateTimezones(),
    ],
  },
  {
    displayName: "First day of the week",
    description: "Starting day of the week for data sorting and display.",
    type: "select",
    defaultValue: "sunday",
    internalName: "first_day",
    options: [
      {
        label: "Sunday",
        value: "sunday",
      },
      {
        label: "Monday",
        value: "monday",
      },
    ],
  },
  {
    displayName: "Use 24 hour time",
    description:
      "If selected, uses and displays 24 hour time instead of am/pm.",
    type: "switch",
    defaultValue: false,
    internalName: "use_24_hour_time",
  },
];

const contentSettings: Setting<ContentSettings>[] = [
  {
    displayName: "Use safe browsing",
    description:
      "Prevents all content marked as NSFW from displaying automatically. An additional click is required to display the content. Applies to uploaded content and content in Inspiration view.",
    type: "switch",
    defaultValue: true,
    internalName: "censor_nsfw",
  },
  {
    displayName: "Display NSFW content in Inspiration view",
    description:
      "Allows NSFW content to appear in Inspiration view. If disabled, NSFW content is ignored, and NSFW subreddits are inaccessible.",
    type: "switch",
    defaultValue: true,
    internalName: "show_nsfw_in_inspiration",
  },
  {
    displayName: "Show NSFW subreddits in autocomplete",
    description:
      "Allows NSFW subreddits to appear in autocompletions throughout PostDaddy.",
    type: "switch",
    defaultValue: true,
    internalName: "show_nsfw_in_autocomplete",
  },
  {
    displayName: "Link to old Reddit",
    description:
      "If selected, all links to Reddit within PostDaddy will point to old.reddit.com instead of the newer interface.",
    type: "switch",
    defaultValue: false,
    internalName: "link_to_old_reddit",
  },
];

interface SettingCard<T> {
  title: string;
  description: string;
  settings: Setting<T>[];
}

const settingCards: SettingCard<AllSettings>[] = [
  {
    title: "Date Preferences",
    description: "Manage how dates and times are displayed in PostDaddy.",
    settings: timeSettings,
  },
  {
    title: "Content Preferences",
    description: "Control how content is displayed in PostDaddy.",
    settings: contentSettings,
  },
];

export const AccountPreferences = (props: StackProps) => {
  const cards = settingCards.map((card) => (
    <Stack key={card.title} as="section" spacing="6" {...props}>
      <HeadingGroup
        title={card.title}
        size="xs"
        description={card.description}
      />
      <PreferencesCard settings={card.settings} />
    </Stack>
  ));
  return <>{cards}</>;
};

const defaultState: State<AllSettings, string | boolean> = {
  use_24_hour_time: {
    loading: false,
    updatedValue: undefined,
  },
  timezone: {
    loading: false,
    updatedValue: undefined,
  },
  first_day: {
    loading: false,
    updatedValue: undefined,
  },
  link_to_old_reddit: {
    loading: false,
    updatedValue: undefined,
  },
  color_mode: {
    loading: false,
    updatedValue: undefined,
  },
  censor_nsfw: {
    loading: false,
    updatedValue: undefined,
  },
  show_nsfw_in_inspiration: {
    loading: false,
    updatedValue: undefined,
  },
  show_nsfw_in_autocomplete: {
    loading: false,
    updatedValue: undefined,
  },
};

interface PreferencesCardProps {
  settings: Setting<AllSettings>[];
}

function PreferencesCard(props: PreferencesCardProps) {
  const [state, dispatch] = React.useReducer(
    getLoadStateReducer<AllSettings, string | boolean>(),
    defaultState,
  );
  const appContext = useApplicationContext();
  const contextDispatch = useContextDispatch();
  const isDesktop = useIsDesktop();
  const toast = useToast();

  return (
    <Card>
      <Stack spacing="5" divider={<StackDivider />}>
        {props.settings.map((setting, id) => (
          <Stack
            key={id}
            justify="space-between"
            alignItems={isDesktop ? "center" : "flex-start"}
            direction={isDesktop ? "row" : "column"}
            spacing={{ base: "4", md: "16" }}
          >
            <Stack spacing="0.5" fontSize="sm">
              <HStack spacing={2}>
                <Text color="emphasized" fontWeight="medium">
                  {setting.displayName}
                </Text>
                {setting.beta === true && (
                  <Badge colorScheme={"blue"}>Beta</Badge>
                )}
              </HStack>
              <Text color="muted">{setting.description}</Text>
            </Stack>
            {setting.type === "switch" && (
              <Stack
                spacing={5}
                direction={isDesktop ? "row" : "row-reverse"}
                align={"center"}
              >
                {state[setting.internalName].loading && <Spinner />}
                <Switch
                  isDisabled={state[setting.internalName].loading}
                  onChange={async (event) => {
                    dispatch({
                      type: "submit",
                      setting: setting.internalName,
                      newValue: event.target.checked,
                    });
                    const [result, response] = await updateSettings(
                      {
                        [setting.internalName]: event.target.checked,
                      },
                      contextDispatch,
                    );
                    generateUpdateNotification(setting, result, toast);
                    dispatch({
                      type: "completed",
                      setting: setting.internalName,
                    });
                  }}
                  defaultChecked={
                    setting.stateAccessor?.(appContext, setting.internalName) ??
                    (appContext.user.settings[
                      setting.internalName
                    ] as boolean) ??
                    setting.defaultValue
                  }
                  size={"lg"}
                />
              </Stack>
            )}
            {setting.type === "select" && (
              <Stack
                width={isDesktop ? "40%" : "100%"}
                spacing={5}
                direction={isDesktop ? "row" : "row-reverse"}
                align={"center"}
              >
                {state[setting.internalName].loading && <Spinner />}
                <Select
                  isDisabled={state[setting.internalName].loading}
                  onChange={async (event) => {
                    dispatch({
                      type: "submit",
                      setting: setting.internalName,
                      newValue: event.target.value,
                    });
                    const [result, response] = await updateSettings(
                      {
                        [setting.internalName]:
                          setting.options[event.target.selectedIndex]?.value ??
                          null,
                      },
                      contextDispatch,
                    );
                    generateUpdateNotification(setting, result, toast);
                    dispatch({
                      type: "completed",
                      setting: setting.internalName,
                    });
                  }}
                  value={
                    (state[setting.internalName].updatedValue as string) ??
                    setting.stateAccessor?.(appContext, setting.internalName) ??
                    (appContext.user.settings[
                      setting.internalName
                    ] as string) ??
                    setting.defaultValue
                  }
                >
                  {setting.options.map((option) => (
                    <option key={option.label} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Stack>
            )}
          </Stack>
        ))}
      </Stack>
    </Card>
  );
}

function generateUpdateNotification(
  setting: Setting<AllSettings>,
  result: boolean,
  toast: ReturnType<typeof useToast>,
) {
  generateNotification(
    {
      title: result ? "Setting Saved" : "Update Failed",
      description: result
        ? `Setting "${setting.displayName}" has been updated.`
        : `Setting "${setting.displayName}" was not updated.`,
      hasClose: true,
      type: result ? NotificationType.Success : NotificationType.Error,
    },
    toast,
  );
}
