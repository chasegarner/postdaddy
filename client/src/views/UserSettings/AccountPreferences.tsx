import {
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
import { Card } from "../../components/Card";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import {
  reloadUserInfo,
  Settings,
  useUserInfo,
} from "../../context/UserInfoContext";
import { runPutRequest } from "../../utils";
import { HeadingGroup } from "./HeadingGroup";

interface BaseSetting {
  displayName: string;
  internalName: keyof Settings;
  description: string;
  type: string;
}

interface SwitchSetting extends BaseSetting {
  type: "switch";
  defaultValue: boolean;
}

interface SelectSetting extends BaseSetting {
  type: "select";
  defaultValue: string;
  options: { label: string; value: string }[];
}

type Setting = SwitchSetting | SelectSetting;

const settings: Setting[] = [
  // {
  //   displayName: "Application Mode",
  //   description: "Optimizes Agent's interface for different use cases.",
  //   type: "select",
  //   selected: "marketing",
  //   options: [
  //     { label: "Marketing Firm", value: "marketing" },
  //     { label: "OnlyFans Agency", value: "of" },
  //   ],
  //   onChange: (value) => {},
  // },
  {
    displayName: "Default view",
    description: "Sets Agent's default view for displaying scheduled content.",
    type: "select",
    defaultValue: "list",
    options: [
      { label: "List", value: "list" },
      { label: "Calendar", value: "calendar" },
    ],
    internalName: "default_view",
  },
  // {
  //   displayName: "Color Mode",
  //   description: "Sets Agent's color scheme.",
  //   type: "select",
  //   selected: "system",
  //   options: [
  //     { label: "Use System Settings", value: "system" },
  //     { label: "Light Mode", value: "light" },
  //     { label: "Dark Mode", value: "dark" },
  //   ],
  //   onChange: (value) => {},
  // },
  {
    displayName: "Use 24 hour time",
    description:
      "If selected, all time formats and inputs will be displayed in military time.",
    type: "switch",
    defaultValue: false,
    internalName: "use_24_hour_time",
  },
];

export const AccountPreferences = (props: StackProps) => (
  <Stack as="section" spacing="6" {...props}>
    <HeadingGroup
      title="Preferences"
      size="xs"
      description="Options that apply inside Agent"
    />
    <PreferencesCard />
  </Stack>
);

interface TempValue<T> {
  loading: boolean;
  updatedValue: T | undefined;
}

type State<T> = Record<keyof Settings, TempValue<T>>;

interface BaseAction<T> {
  setting: keyof Settings;
}

interface SubmitAction<T> extends BaseAction<T> {
  type: "submit";
  newValue: T;
}

interface CompletedAction<T> extends BaseAction<T> {
  type: "completed";
}

type Action<T> = SubmitAction<T> | CompletedAction<T>;

function loadStateReducer<T>(state: State<T>, action: Action<T>): State<T> {
  switch (action.type) {
    case "submit": {
      return {
        ...state,
        [action.setting]: {
          loading: true,
          updatedValue: action.newValue,
        },
      };
    }
    case "completed": {
      return {
        ...state,
        [action.setting]: {
          loading: false,
          updatedValue: undefined,
        },
      };
    }
    default: {
      throw new Error(`Unhandled action type: ${action}`);
    }
  }
}

const PreferencesCard = () => {
  const [state, dispatch] = React.useReducer(loadStateReducer, {
    use_24_hour_time: {
      loading: false,
      updatedValue: undefined,
    },
    default_view: {
      loading: false,
      updatedValue: undefined,
    },
  });
  const userInfo = useUserInfo();
  const toast = useToast();

  return (
    <Card>
      <Stack spacing="5" divider={<StackDivider />}>
        {/* <Stack spacing="1">
            <Text fontSize="lg" fontWeight="medium">
              Preferences
            </Text>
            <Text fontSize="sm" color="muted">
              Options that apply inside Agent.
            </Text>
          </Stack> */}
        {settings.map((setting, id) => (
          <Stack
            key={id}
            justify="space-between"
            alignItems={"center"}
            direction="row"
            spacing="4"
          >
            <Stack spacing="0.5" fontSize="sm">
              <Text color="emphasized" fontWeight="medium">
                {setting.displayName}
              </Text>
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
                    const result = await updateSettings(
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
                    (userInfo.state.userInfo.settings[
                      setting.internalName
                    ] as boolean) ?? setting.defaultValue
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
                    const result = await updateSettings(
                      { [setting.internalName]: event.target.value },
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

async function updateSettings(
  settings: Record<string, any>,
  userDispatch: ReturnType<typeof useUserInfo>["dispatch"]
) {
  const response = await runPutRequest(
    `https://api.${SERVICE_URL}/v1/settings`,
    settings
  );
  if (response.statusCode === 200) {
    await reloadUserInfo(userDispatch);
    return true;
  }
  return false;
}

function generateUpdateNotification(
  setting: Setting,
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
