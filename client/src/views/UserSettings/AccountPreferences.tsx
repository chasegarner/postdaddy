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
import { reloadUserInfo, useUserInfo } from "../../context/UserInfoContext";
import { Settings } from "../../model/app-context";
import { runPutRequest } from "../../utils";
import { HeadingGroup } from "./HeadingGroup";
import { getLoadStateReducer, Setting, State } from "./model";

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

const settings: Setting<Settings>[] = [
  {
    displayName: "Timezone",
    description: "The timezone that PostWiz uses.",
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
    displayName: "Color mode",
    description: "The color scheme that PostWiz uses.",
    type: "select",
    defaultValue: undefined,
    internalName: "color_mode",
    options: [
      {
        label: "System",
        value: "system",
      },
      {
        label: "Light",
        value: "light",
      },
      {
        label: "Dark",
        value: "dark",
      },
    ],
    beta: true,
  },
  {
    displayName: "Use 24 hour time",
    description:
      "If selected, all time formats and inputs will be displayed in military time.",
    type: "switch",
    defaultValue: false,
    internalName: "use_24_hour_time",
  },
  {
    displayName: "Link to old Reddit",
    description:
      "If selected, all links that link to Reddit within PostWiz will point to old.reddit.com instead of the redesigned interface. This option has no effect on posts.",
    type: "switch",
    defaultValue: false,
    internalName: "link_to_old_reddit",
  },
];

export const AccountPreferences = (props: StackProps) => (
  <Stack as="section" spacing="6" {...props}>
    <HeadingGroup
      title="Preferences"
      size="xs"
      description="Options that apply inside PostWiz"
    />
    <PreferencesCard />
  </Stack>
);

const defaultState: State<Settings, string | boolean> = {
  use_24_hour_time: {
    loading: false,
    updatedValue: undefined,
  },
  timezone: {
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
};

const PreferencesCard = () => {
  const [state, dispatch] = React.useReducer(
    getLoadStateReducer<Settings, string | boolean>(),
    defaultState
  );
  const userInfo = useUserInfo();
  const toast = useToast();

  return (
    <Card>
      <Stack spacing="5" divider={<StackDivider />}>
        {settings.map((setting, id) => (
          <Stack
            key={id}
            justify="space-between"
            alignItems={"center"}
            direction="row"
            spacing="4"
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
            {userInfo.state.userInfo.settings && setting.type === "switch" && (
              <HStack spacing={5}>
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
                      userInfo.dispatch
                    );
                    generateUpdateNotification(setting, result, toast);
                    dispatch({
                      type: "completed",
                      setting: setting.internalName,
                    });
                  }}
                  defaultChecked={
                    setting.stateAccessor?.(
                      userInfo.state,
                      setting.internalName
                    ) ??
                    (userInfo.state.userInfo.settings[
                      setting.internalName
                    ] as boolean) ??
                    setting.defaultValue
                  }
                  size={"lg"}
                />
              </HStack>
            )}
            {userInfo.state.userInfo.settings && setting.type === "select" && (
              <HStack width={"40%"} spacing={5}>
                {state[setting.internalName].loading && <Spinner />}
                <Select
                  isDisabled={state[setting.internalName].loading}
                  onChange={async (event) => {
                    dispatch({
                      type: "submit",
                      setting: setting.internalName,
                      newValue: event.target.value,
                    });
                    console.log(
                      `This: ${
                        setting.options[event.target.selectedIndex]?.value
                      }`
                    );
                    const [result, response] = await updateSettings(
                      {
                        [setting.internalName]:
                          setting.options[event.target.selectedIndex]?.value ??
                          null,
                      },
                      userInfo.dispatch
                    );
                    generateUpdateNotification(setting, result, toast);
                    dispatch({
                      type: "completed",
                      setting: setting.internalName,
                    });
                  }}
                  value={
                    (state[setting.internalName].updatedValue as string) ??
                    setting.stateAccessor?.(
                      userInfo.state,
                      setting.internalName
                    ) ??
                    (userInfo.state.userInfo.settings[
                      setting.internalName
                    ] as string) ??
                    setting.defaultValue
                  }
                >
                  {setting.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </HStack>
            )}
          </Stack>
        ))}
      </Stack>
    </Card>
  );
};

function generateUpdateNotification(
  setting: Setting<Settings>,
  result: boolean,
  toast: ReturnType<typeof useToast>
) {
  generateNotification(
    {
      title: result ? "Setting Saved" : "Update Failed",
      description: result
        ? `Setting "${setting.displayName}" has been updated.`
        : `Setting "${setting.displayName}" was not updated.`,
      hasClose: true,
      type: result ? NotificationType.Informational : NotificationType.Error,
    },
    toast
  );
}
