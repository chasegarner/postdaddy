import {
  Button,
  Flex,
  FlexProps,
  Stack,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import React from "react";
import Cookies from "js-cookie";
import { useIsDesktop } from "../../hooks/desktop";

type Props = {
  title: string;
  description: string;
  action?: {
    text: string;
    onClick: () => void;
  };
  closable?: {
    key: string;
    intervalInDays: number;
  };
  flexProps?: FlexProps;
};

export function UpgradeBanner(props: Props) {
  const { title, description, action, closable, flexProps } = props;

  const isDesktop = useIsDesktop();

  const backgroundColor = useColorModeValue("green.100", "green.900");
  const accentColor = useColorModeValue("green.300", "green.700");
  const titleColor = useColorModeValue("green.900", "green.50");

  const [showBanner, setShowBanner] = React.useState(
    closable === undefined
      ? true
      : Cookies.get(`upgrade-banner-dismissed-${closable.key}`) === undefined,
  );

  if (!showBanner) {
    return null;
  }

  return (
    <Flex
      borderLeftWidth={8}
      borderLeftColor={accentColor}
      rounded={"lg"}
      backgroundColor={backgroundColor}
      py="4"
      pl="0"
      pr="4"
      {...flexProps}
    >
      <Stack
        flexGrow={1}
        pl={4}
        gap={isDesktop ? 4 : 2}
        direction={isDesktop ? "row" : "column"}
        justify={"space-between"}
        align={isDesktop ? "center" : "stretch"}
      >
        <Stack spacing={0.5} flexGrow={1}>
          <Text
            color={titleColor}
            fontSize={isDesktop ? "md" : "sm"}
            fontWeight={"bold"}
          >
            {title}
          </Text>
          <Text
            maxWidth={"2xl"}
            // color={textColor}
            // fontWeight={"medium"}
            fontSize={isDesktop ? "md" : "sm"}
          >
            {description}
          </Text>
        </Stack>
        <Stack justify={"stretch"} direction={"row"}>
          {action !== undefined && (
            <Button
              onClick={action.onClick}
              colorScheme="green"
              size={isDesktop ? "md" : "sm"}
            >
              {action.text}
            </Button>
          )}
          {closable !== undefined && (
            <Button
              colorScheme="green"
              variant={"ghost"}
              size={isDesktop ? "md" : "sm"}
              onClick={() => {
                if (closable !== undefined) {
                  Cookies.set(
                    `upgrade-banner-dismissed-${closable.key}`,
                    "true",
                    {
                      expires: closable.intervalInDays,
                    },
                  );
                  setShowBanner(false);
                }
              }}
            >
              Dismiss
            </Button>
          )}
        </Stack>
      </Stack>
    </Flex>
  );
}
