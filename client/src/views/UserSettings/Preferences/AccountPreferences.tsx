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
import { updateSettings } from "../../../api/settings";
import { Card } from "../../../components/Card";
import {
  showNotification,
  NotificationType,
} from "../../../context/NotificationContext";
import {
  useApplicationContext,
  useReloadApplicationState,
} from "../../../context/UserInfoContext";
import {
  AllSettings,
  ContentSettings,
  TimeSettings,
} from "../../../model/app-context";
import { HeadingGroup } from "../HeadingGroup";
import { getLoadStateReducer, Setting, State } from "./model";
import { useIsDesktop } from "../../../hooks/desktop";
import { useQueryClient } from "@tanstack/react-query";
import { Query } from "../../../query";

function generateTimezones() {
  const svo: any = Intl.supportedValuesOf;
  return svo("timeZone").map((zone: string) => ({
    label: zone,
    value: zone,
  }));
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
    description: "Starting day of the week for data display.",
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
      "If selected, uses and displays 24 hour time instead of AM/PM.",
    type: "switch",
    defaultValue: false,
    internalName: "use_24_hour_time",
  },
];

interface SettingCard<T> {
  title: string;
  description: string;
  settings: Setting<T>[];
}

export function AccountPreferences(props: StackProps) {
  const queryClient = useQueryClient();

  const contentSettings: Setting<ContentSettings>[] = React.useMemo(
    () => [
      {
        displayName: "Use safe browsing",
        description:
          "Prevents all content marked as NSFW from displaying automatically. An additional click is required to display the content.",
        type: "switch",
        defaultValue: true,
        internalName: "censor_nsfw",
      },
      {
        displayName: "Show NSFW subreddits in autocomplete",
        description:
          "Allows NSFW subreddits to appear in autocompletions throughout PostDaddy.",
        type: "switch",
        defaultValue: true,
        internalName: "show_nsfw_in_autocomplete",
        onChange: () => {
          console.log("Queries are invalidated");
          queryClient.invalidateQueries({
            queryKey: [Query.SubredditAutocomplete],
          });
        },
      },
      {
        displayName: "Link to old Reddit",
        description:
          "If selected, all links to Reddit within PostDaddy will point to old.reddit.com instead of the modern interface.",
        type: "switch",
        defaultValue: false,
        internalName: "link_to_old_reddit",
      },
    ],
    [queryClient],
  );

  const settingCards: SettingCard<AllSettings>[] = React.useMemo(
    () => [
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
    ],
    [contentSettings],
  );

  return settingCards.map((card) => (
    <Stack as="section" key={card.title} spacing="6" {...props}>
      <HeadingGroup
        description={card.description}
        size="xs"
        title={card.title}
      />
      <PreferencesCard settings={card.settings} />
    </Stack>
  ));
}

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
  const reloadApplicationState = useReloadApplicationState();
  const isDesktop = useIsDesktop();
  const toast = useToast();

  return (
    <Card>
      <Stack divider={<StackDivider />} spacing="5">
        {props.settings.map((setting) => (
          <Stack
            alignItems={isDesktop ? "center" : "flex-start"}
            direction={isDesktop ? "row" : "column"}
            justify="space-between"
            key={setting.internalName}
            spacing={{ base: "4", md: "16" }}
          >
            <Stack fontSize="sm" spacing="0.5">
              <HStack spacing={2}>
                <Text color="emphasized" fontWeight="medium">
                  {setting.displayName}
                </Text>
                {setting.beta === true && (
                  <Badge colorScheme="blue">Beta</Badge>
                )}
              </HStack>
              <Text color="muted">{setting.description}</Text>
            </Stack>
            {setting.type === "switch" && (
              <Stack
                align="center"
                direction={isDesktop ? "row" : "row-reverse"}
                spacing={5}
              >
                {state[setting.internalName].loading && <Spinner />}
                <Switch
                  defaultChecked={
                    setting.stateAccessor?.(appContext, setting.internalName) ??
                    (appContext.user.settings[
                      setting.internalName
                    ] as boolean) ??
                    setting.defaultValue
                  }
                  isDisabled={state[setting.internalName].loading}
                  onChange={async (event) => {
                    dispatch({
                      type: "submit",
                      setting: setting.internalName,
                      newValue: event.target.checked,
                    });
                    const [result] = await updateSettings(
                      {
                        [setting.internalName]: event.target.checked,
                      },
                      reloadApplicationState,
                    );
                    generateUpdateNotification(setting, result, toast);
                    setting.onChange?.();
                    dispatch({
                      type: "completed",
                      setting: setting.internalName,
                    });
                  }}
                  size="lg"
                />
              </Stack>
            )}
            {setting.type === "select" && (
              <Stack
                align="center"
                direction={isDesktop ? "row" : "row-reverse"}
                spacing={5}
                width={isDesktop ? "40%" : "100%"}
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
                    const [result] = await updateSettings(
                      {
                        [setting.internalName]:
                          setting.options[event.target.selectedIndex]?.value ??
                          null,
                      },
                      reloadApplicationState,
                    );
                    generateUpdateNotification(setting, result, toast);
                    setting.onChange?.();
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
  showNotification(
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
