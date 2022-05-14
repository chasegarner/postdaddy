import {
  Center,
  Grid,
  GridItem,
  Heading,
  HStack,
  Progress,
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
  DebugSettings,
  reloadUserInfo,
  useUserInfo,
} from "../../context/UserInfoContext";
import { runPutRequest } from "../../utils";
import { HeadingGroup } from "./HeadingGroup";
import { getLoadStateReducer, Setting, State } from "./model";

const settings: Setting<DebugSettings>[] = [
  {
    displayName: "Subscription Select",
    description:
      "(Testing) Changes the subscription level for your personal account.",
    type: "select",
    defaultValue: "list",
    options: [
      { label: "The Virgin Tryer (none)", value: "none" },
      { label: "The Basic Bro (basic)", value: "basic" },
      { label: "The Chad Karma Grabber (premium)", value: "premium" },
      { label: "God Mode (unlimited)", value: "unlimited" },
    ],
    internalName: "personal_subscription",
    stateAccessor: (state, internalName) => {
      return state.currentPlan.planType;
    },
  },
];

export const SubscriptionSettings = (props: StackProps) => (
  <Stack as="section" spacing="6" {...props}>
    <HeadingGroup
      title="Personal Subscription"
      size="xs"
      description="Manage your individual subscription to Agent."
    />
    <DebugSubscriptionCard />
    <HeadingGroup
      title="Limits"
      size="xs"
      description="Manage your individual subscription to Agent."
    />
    <LimitsCard />
  </Stack>
);

const defaultState: State<DebugSettings, string | boolean> = {
  personal_subscription: {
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
                    (setting.stateAccessor?.(
                      userInfo.state,
                      setting.internalName
                    ) as boolean) ?? setting.defaultValue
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
    `https://api.${SERVICE_URL}/v1/debug`,
    settings
  );
  if (response.statusCode === 200) {
    await reloadUserInfo(userDispatch);
    return true;
  }
  return false;
}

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

function LimitsCard() {
  const userInfo = useUserInfo();
  // const userHasUnlimitedPosts;
  // const userHasUnlimitedLinkedAccounts;

  return (
    <Card>
      <Center mb={"6"}>
        <Heading size={"xs"}>(Month)</Heading>
      </Center>
      <Grid templateColumns={"1fr 4fr"} gap={"5"} alignItems={"center"}>
        <GridItem>
          <Stack align={"center"} direction="row" spacing="2" fontSize="sm">
            <Text fontSize={"sm"} color="emphasized" fontWeight="medium">
              Posts
            </Text>
            <Text color="muted">
              {userInfo.state.currentPlan.limits?.monthlyPostStats.scheduled}/
              {userInfo.state.currentPlan.limits?.monthlyPostStats.limit}
            </Text>
          </Stack>
        </GridItem>
        <GridItem>
          <Progress />
        </GridItem>
        <GridItem>
          <Stack align={"center"} direction="row" spacing="2" fontSize="sm">
            <Text
              whiteSpace={"nowrap"}
              fontSize={"sm"}
              color="emphasized"
              fontWeight="medium"
            >
              Linked Accounts
            </Text>
            <Text color="muted">
              {userInfo.state.currentPlan.redditAccounts?.length}/
              {userInfo.state.currentPlan.limits?.redditAccountConnectionLimit}
            </Text>
          </Stack>
        </GridItem>
        <GridItem>
          {userInfo.state.currentPlan.limits?.redditAccountConnectionLimit ? (
            <Progress
              value={
                ((userInfo.state.currentPlan.redditAccounts?.length ?? 1) /
                  (userInfo.state.currentPlan.limits
                    ?.redditAccountConnectionLimit ?? 1)) *
                100
              }
            />
          ) : (
            "Unlimited 😎"
          )}
        </GridItem>
      </Grid>
    </Card>
  );
}
