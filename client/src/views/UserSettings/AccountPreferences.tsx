import {
  Box,
  Container,
  Select,
  Stack,
  StackDivider,
  StackProps,
  Switch,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import * as React from "react";
import { Card } from "../../components/Card";
import { reloadUserInfo, useUserInfo } from "../../context/UserInfoContext";
import { runPutRequest } from "../../utils";
import { HeadingGroup } from "./HeadingGroup";

interface BaseSetting {
  name: string;
  description: string;
  type: string;
}

interface SwitchSetting extends BaseSetting {
  type: "switch";
  isActive: boolean;
  onClick: (value: boolean) => void;
}

interface SelectSetting extends BaseSetting {
  type: "select";
  selected: string | undefined;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
}

type Settings = SwitchSetting | SelectSetting;

export function buildSettings(
  userState: ReturnType<typeof useUserInfo>["state"],
  userDispatch: ReturnType<typeof useUserInfo>["dispatch"]
): Settings[] {
  return [
    // {
    //   name: "Application Mode",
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
      name: "Default view",
      description:
        "Sets Agent's default view for displaying scheduled content.",
      type: "select",
      selected: userState.userInfo.settings?.default_view ?? "list",
      options: [
        { label: "List", value: "list" },
        { label: "Calendar", value: "calendar" },
      ],
      onChange: (value) => {
        updateSettings({ default_view: value.toLowerCase() }, userDispatch);
      },
    },
    // {
    //   name: "Color Mode",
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
      name: "Use 24 hour time",
      description:
        "If selected, all time formats and inputs will be displayed in military time.",
      type: "switch",
      isActive: userState.userInfo.settings?.use_24_hour_time ?? false,
      onClick: (value: boolean) => {
        updateSettings(
          {
            use_24_hour_time: value,
          },
          userDispatch
        );
      },
    },
  ];
}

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

const PreferencesCard = () => {
  const userInfo = useUserInfo();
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
        {buildSettings(userInfo.state, userInfo.dispatch).map((setting, id) => (
          <Stack
            key={id}
            justify="space-between"
            alignItems={"center"}
            direction="row"
            spacing="4"
          >
            <Stack spacing="0.5" fontSize="sm">
              <Text color="emphasized" fontWeight="medium">
                {setting.name}
              </Text>
              <Text color="muted">{setting.description}</Text>
            </Stack>
            {userInfo.state.userInfo.settings && setting.type === "switch" && (
              <Switch
                onChange={(event) => setting.onClick(event.target.checked)}
                defaultChecked={setting.isActive}
                size={"lg"}
              />
            )}
            {userInfo.state.userInfo.settings && setting.type === "select" && (
              <Select
                onChange={(event) => setting.onChange(event.target.value)}
                value={setting.selected}
                maxWidth={"40%"}
              >
                {setting.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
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
  }
  await reloadUserInfo(userDispatch);
}
