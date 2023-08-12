import { useBreakpointValue } from "@chakra-ui/react";

export function useIsDesktop() {
  return (
    useBreakpointValue(
      { base: false, md: true },
      { fallback: "md", ssr: false },
    ) ?? true
  );
}
