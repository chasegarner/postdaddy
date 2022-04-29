import { Box, Stack, Text } from "@chakra-ui/react";
import * as React from "react";

interface Props {
  label: string;
  children: React.ReactNode;
  // isCollapsable: boolean;
}

export const SidebarGroup = (props: Props) => {
  const { label, children } = props;
  return (
    <Box>
      <Text
        px="3"
        fontSize="sm"
        fontWeight="semibold"
        textTransform="uppercase"
        letterSpacing="wide"
        mb="3"
      >
        {label}
      </Text>
      {/* <Collapse in={isOpen} animateOpacity> */}
      <Stack spacing="1">{children}</Stack>
      {/* </Collapse> */}
    </Box>
  );
};
