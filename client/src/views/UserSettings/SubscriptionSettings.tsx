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
import { useNavigate } from "react-router-dom";
import { updateDebugSettings } from "../../api/settings";
import { Card } from "../../components/Card";
import { LimitsCard } from "../../components/UsageCard";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import { useUserInfo } from "../../context/UserInfoContext";
import { DebugSettings } from "../../model/app-context";
import { Paths } from "../../routes";
import { getActiveTeamId } from "../../team";
import { ManageSubscriptionsView } from "../Subscription/ManageSubscriptionsView";
import { SubscriptionSelectView } from "../Subscription/SubscriptionSelectView";
import { HeadingGroup } from "./HeadingGroup";
import { getLoadStateReducer, Setting, State } from "./model";

const settings: Setting<DebugSettings>[] = [
  {
    displayName: "Subscription Select",
    description:
      "(Visible for testing) Changes the subscription level for your personal account.",
    type: "select",
    defaultValue: "list",
    options: [
      { label: "The Virgin Tryer (none)", value: "none" },
      { label: "The Basic Bro (basic)", value: "basic" },
      { label: "The Chad Karma Grabber (premium)", value: "premium" },
      { label: "God Mode (unlimited)", value: "unlimited" },
    ],
    internalName: "subscription",
    stateAccessor: (state, internalName) => {
      return state.currentPlan.planType;
    },
  },
];

const teamSettings: Setting<DebugSettings>[] = [
  {
    displayName: "Subscription Select",
    description:
      "(Visible for testing) Changes the subscription level for your team.",
    type: "select",
    defaultValue: "list",
    options: [
      { label: "No Subscription", value: "team-none" },
      { label: "Small Business", value: "business" },
      { label: "Enterprise", value: "enterprise" },
    ],
    internalName: "subscription",
    stateAccessor: (state, internalName) => {
      return state.currentPlan.planType;
    },
  },
];

export const SubscriptionSettings = (props: StackProps) => {
  const userInfo = useUserInfo();
  const navigate = useNavigate();

  if (userInfo.state.currentPlan.planType === "none") {
    return (
      <SubscriptionSelectView
        selectAction={(tier, monthly) => {
          navigate(
            Paths.CreateNewSubscription +
              `?tier=${tier}&period=${monthly ? "monthly" : "annual"}`
          );
        }}
      />
    );
  }
  return (
    <Stack as="section" spacing="6" {...props}>
      <HeadingGroup
        title="Subscription"
        size="xs"
        description="Manage your subscription to PostDaddy."
      />
      <ManageSubscriptionsView />
      <HeadingGroup
        title="Limits"
        size="xs"
        description="Check your usage for the current month."
      />
      <LimitsCard />
    </Stack>
  );
};

const defaultState: State<DebugSettings, string | boolean> = {
  subscription: {
    loading: false,
    updatedValue: undefined,
  },
};

const DebugSubscriptionCard = () => {
  const [state, dispatch] = React.useReducer(
    getLoadStateReducer<DebugSettings, string | boolean>(),
    defaultState
  );
  const userInfo = useUserInfo();
  const toast = useToast();

  return (
    <Card>
      <Stack spacing="5" divider={<StackDivider />}>
        {(getActiveTeamId() !== undefined ? teamSettings : settings).map(
          (setting, id) => (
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
              {userInfo.state.userInfo.settings &&
                setting.type === "switch" && (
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
                        const [result] = await updateDebugSettings(
                          {
                            [setting.internalName as any]: event.target.checked,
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
                        (setting.stateAccessor?.(
                          userInfo.state,
                          setting.internalName
                        ) as boolean) ?? setting.defaultValue
                      }
                      size={"lg"}
                    />
                  </HStack>
                )}
              {userInfo.state.userInfo.settings &&
                setting.type === "select" && (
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
                        const [result] = await updateDebugSettings(
                          { [setting.internalName as any]: event.target.value },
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
          )
        )}
      </Stack>
    </Card>
  );
};

function generateUpdateNotification(
  setting: Setting<DebugSettings>,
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
