import {
  HStack,
  Spinner,
  Stack,
  StackDivider,
  StackProps,
  Switch,
  Text,
  useToast,
} from "@chakra-ui/react";
import * as React from "react";
import { Card } from "../../../components/Card";
import { HeadingGroup } from "../HeadingGroup";
import { useIsDesktop } from "../../../hooks/desktop";
import {
  MarketingEmailType,
  subscribeUserToEmailType,
  unsubscribeUserFromEmailType,
} from "../../../api/user";
import {
  reloadUserInfo,
  useApplicationContext,
  useUserInfo,
} from "../../../context/UserInfoContext";
import {
  NotificationType,
  showNotification,
  showErrorNotification,
} from "../../../context/NotificationContext";

interface MarketingEmailData {
  title: string;
  description: string;
  code: string;
  type: MarketingEmailType;
}

const emailTypes: MarketingEmailData[] = [
  {
    title: "Product Updates",
    description: "Be the first to know about new product features and updates.",
    code: "updates",
    type: "product_updates",
  },
  {
    title: "Exclusive Offers & News",
    description:
      "Discover the latest promotions and offers that'll elevate your experience with PostDaddy.",
    code: "marketing",
    type: "product_offers",
  },
  {
    title: "Feedback Requests & Surveys",
    description:
      "Tell us what you think, and get rewarded for helping us make PostDaddy better.",
    code: "feedback",
    type: "product_feedback",
  },
];

export function EmailPreferences(props: StackProps) {
  return (
    <Stack as="section" spacing="6" {...props}>
      <HeadingGroup
        description="Update the types of emails you receive from PostDaddy."
        size="xs"
        title="Email Preferences"
      />
      <PreferencesCard />
    </Stack>
  );
}

function PreferencesCard() {
  const isDesktop = useIsDesktop();
  const toast = useToast();

  const { dispatch } = useUserInfo();
  const { user } = useApplicationContext();

  const [loadingStates, setLoadingStates] = React.useState<
    Record<MarketingEmailType, boolean>
  >({
    product_offers: false,
    product_updates: false,
    product_feedback: false,
  });

  async function reloadState() {
    await reloadUserInfo(dispatch);
  }

  return (
    <Card>
      <Stack divider={<StackDivider />} spacing="5">
        {emailTypes.map((emailType) => (
          <Stack
            alignItems={isDesktop ? "center" : "flex-start"}
            direction={isDesktop ? "row" : "column"}
            justify="space-between"
            key={emailType.code}
            spacing={{ base: "4", md: "16" }}
          >
            <Stack fontSize="sm" spacing="0.5">
              <HStack spacing={2}>
                <Text color="emphasized" fontWeight="medium">
                  {emailType.title}
                </Text>
              </HStack>
              <Text color="muted">{emailType.description}</Text>
            </Stack>
            <Stack
              align="center"
              direction={isDesktop ? "row" : "row-reverse"}
              spacing={5}
            >
              {loadingStates[emailType.type] && <Spinner />}
              <Switch
                isDisabled={loadingStates[emailType.type]}
                defaultChecked={user.emails[emailType.type]}
                size="lg"
                onChange={async () => {
                  setLoadingStates({
                    ...loadingStates,
                    [emailType.type]: true,
                  });
                  if (user.emails[emailType.type]) {
                    const [success, response] =
                      await unsubscribeUserFromEmailType(emailType.type);

                    if (success) {
                      await reloadState();
                      showNotification(
                        {
                          title: "Unsubscribed Successfully",
                          description:
                            "You've been unsubscribed from the selected email list.",
                          hasClose: true,
                          type: NotificationType.Success,
                        },
                        toast,
                      );
                    } else {
                      showErrorNotification(
                        toast,
                        "Failed to unsubscribe",
                        response,
                      );
                    }
                  } else {
                    const [success, response] = await subscribeUserToEmailType(
                      emailType.type,
                    );

                    if (success) {
                      await reloadState();
                      showNotification(
                        {
                          title: "Subscribed Successfully",
                          description:
                            "You've been subscribed to the selected email list.",
                          hasClose: true,
                          type: NotificationType.Success,
                        },
                        toast,
                      );
                    } else {
                      showErrorNotification(
                        toast,
                        "Failed to subscribe",
                        response,
                      );
                    }
                  }
                  setLoadingStates({
                    ...loadingStates,
                    [emailType.type]: false,
                  });
                }}
              />
            </Stack>
          </Stack>
        ))}
      </Stack>
    </Card>
  );
}
