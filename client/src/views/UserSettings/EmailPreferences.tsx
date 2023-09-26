import {
  HStack,
  Stack,
  StackDivider,
  StackProps,
  Switch,
  Text,
} from "@chakra-ui/react";
import * as React from "react";
import { Card } from "../../components/Card";
import { HeadingGroup } from "./HeadingGroup";
import { useIsDesktop } from "../../hooks/desktop";

interface MarketingEmailType {
  title: string;
  description: string;
  code: string;
}

const emailTypes: MarketingEmailType[] = [
  {
    title: "Product Updates",
    description: "Be the first to know about new product features and updates.",
    code: "updates",
  },
  {
    title: "Exclusive Offers & News",
    description:
      "Discover the latest promotions and offers that'll elevate your experience with PostDaddy.",
    code: "marketing",
  },
];

export function EmailPreferences(props: StackProps) {
  return (
    <Stack as="section" spacing="6" {...props}>
      <HeadingGroup
        description={"Update the types of emails you receive from PostDaddy."}
        size="xs"
        title={"Email Preferences"}
      />
      <PreferencesCard />
    </Stack>
  );
}

function PreferencesCard() {
  const isDesktop = useIsDesktop();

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
              {/* {state[emailType.internalName].loading && <Spinner />} */}
              <Switch
                // isDisabled={state[emailType.internalName].loading}
                checked={true}
                onChange={async (event) => {}}
                size="lg"
              />
            </Stack>
          </Stack>
        ))}
      </Stack>
    </Card>
  );
}
