import {
  Badge,
  Box,
  Button,
  chakra,
  IconButton,
  IconButtonProps,
  useColorModeValue,
} from "@chakra-ui/react";
import * as React from "react";

const Bar = chakra("span", {
  baseStyle: {
    display: "block",
    pos: "absolute",
    w: "1.25rem",
    h: "0.125rem",
    rounded: "full",
    bg: "currentcolor",
    mx: "auto",
    insetStart: "0.125rem",
    transition: "all 0.12s",
  },
});

function ToggleIcon(props: { active: boolean }) {
  const { active } = props;
  return (
    <Box
      aria-hidden
      as="span"
      className="group"
      data-active={active ? "" : undefined}
      display="block"
      h="1.5rem"
      pointerEvents="none"
      pos="relative"
      w="1.5rem"
    >
      <Bar
        _groupActive={{ top: "0.6875rem", transform: "rotate(45deg)" }}
        top="0.4375rem"
      />
      <Bar
        _groupActive={{ bottom: "0.6875rem", transform: "rotate(-45deg)" }}
        bottom="0.4375rem"
      />
    </Box>
  );
}

interface ToggleButtonProps extends IconButtonProps {
  isOpen: boolean;
  showBadge?: boolean;
}

export function ToggleButton(props: ToggleButtonProps) {
  const { isOpen, showBadge, ...iconButtonProps } = props;

  const badgeColor = useColorModeValue("red.500", "red.600");

  return (
    <Button
      color="on-accent"
      position="relative"
      px="0"
      py="0"
      size="sm"
      variant="unstyled"
      zIndex="skipLink"
      {...iconButtonProps}
    >
      <ToggleIcon active={isOpen} />
      {showBadge && (
        <Box
          as="span"
          bg={badgeColor}
          borderRadius="full"
          boxSize="3"
          cursor="pointer"
          fontSize="2xs"
          fontWeight="extrabold"
          position="absolute"
          right="-1px"
          top="-1px"
          userSelect="none"
        />
      )}
    </Button>
  );
}
