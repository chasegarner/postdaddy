import {
  Button,
  ButtonGroup,
  Flex,
  FlexProps,
  Stack,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import React from "react";
import { useIsDesktop } from "../hooks/desktop";

type Props = {
  title: string;
  description: string;
  closable?: {
    key: string;
    intervalInDays: number;
  };
  flexProps?: FlexProps;
};

export function UpgradeBanner(props: Props) {
  const { title, description, closable, flexProps } = props;

  const isDesktop = useIsDesktop();

  const backgroundColor = useColorModeValue("green.100", "green.900");
  const accentColor = useColorModeValue("green.300", "green.700");
  const titleColor = useColorModeValue("green.900", "green.50");
  const textColor = useColorModeValue("green.700", "green.200");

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
        gap={4}
        direction={isDesktop ? "row" : "column"}
        justify={"space-between"}
        align={isDesktop ? "center" : "stretch"}
      >
        <Stack spacing={0.5} flexGrow={1}>
          <Text color={titleColor} fontWeight={"bold"}>
            {title}
          </Text>
          <Text
            maxWidth={"2xl"}
            color={textColor}
            fontWeight={"medium"}
            fontSize={"md"}
          >
            {description}
          </Text>
        </Stack>
        <ButtonGroup>
          <Button colorScheme="green" size={isDesktop ? "md" : "sm"}>
            Learn More
          </Button>
          <Button
            colorScheme="green"
            variant={"ghost"}
            size={isDesktop ? "md" : "sm"}
          >
            Dismiss
          </Button>
        </ButtonGroup>
      </Stack>
    </Flex>
  );
}
