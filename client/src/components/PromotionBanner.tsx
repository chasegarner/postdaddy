import {
  Icon,
  Square,
  Stack,
  StackProps,
  Text,
  useBreakpointValue,
} from "@chakra-ui/react";
import * as React from "react";
import { IconType } from "react-icons";

interface Props extends StackProps {
  title: string;
  children: React.ReactNode;
  icon: IconType;
}

export function PromotionBanner(props: Props) {
  const isMobile = useBreakpointValue(
    { base: true, md: false },
    { ssr: false },
  );

  const { title, icon, children, ...rest } = props;

  return (
    <Stack
      bg="bg-accent"
      borderRadius="xl"
      color="on-accent"
      direction={{ base: "column", sm: "row" }}
      justify="space-between"
      px={{ base: "4", md: "3" }}
      py={{ base: "4", md: "2.5" }}
      spacing={{ base: "3", md: "2" }}
      {...rest}
    >
      <Stack
        align={{ base: "start", md: "center" }}
        direction={{ base: "column", md: "row" }}
        spacing="4"
      >
        {!isMobile && (
          <Square bg="bg-accent-subtle" borderRadius="md" size="12">
            <Icon as={icon} boxSize="6" />
          </Square>
        )}
        <Stack pe={{ base: "4", sm: "0" }} spacing={{ base: "0.5" }}>
          <Text fontWeight="medium">{title}</Text>
          <Text color="on-accent-muted" fontSize="sm">
            {children}
          </Text>
        </Stack>
      </Stack>
    </Stack>
  );
}
