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

export const PromotionBanner = (props: Props) => {
  const isMobile = useBreakpointValue(
    { base: true, md: false },
    { ssr: false },
  );

  const { title, icon, children, ...rest } = props;

  return (
    <Stack
      bg="bg-accent"
      color="on-accent"
      px={{ base: "4", md: "3" }}
      py={{ base: "4", md: "2.5" }}
      borderRadius="xl"
      direction={{ base: "column", sm: "row" }}
      justify="space-between"
      spacing={{ base: "3", md: "2" }}
      {...rest}
    >
      <Stack
        spacing="4"
        direction={{ base: "column", md: "row" }}
        align={{ base: "start", md: "center" }}
      >
        {!isMobile && (
          <Square size="12" bg="bg-accent-subtle" borderRadius="md">
            <Icon as={icon} boxSize="6" />
          </Square>
        )}
        <Stack spacing={{ base: "0.5" }} pe={{ base: "4", sm: "0" }}>
          <Text fontWeight="medium">{title}</Text>
          <Text fontSize={"sm"} color="on-accent-muted">
            {children}
          </Text>
        </Stack>
      </Stack>
    </Stack>
  );
};
