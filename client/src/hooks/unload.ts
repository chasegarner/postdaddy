import React from "react";

export function useBeforeUnload(prompt: string, isBlocked: boolean) {
  const handleUnload = React.useCallback(
    (event: BeforeUnloadEvent) => {
      if (isBlocked) {
        event.preventDefault();
        event.returnValue = prompt;
      }
    },
    [prompt, isBlocked],
  );

  React.useEffect(() => {
    window.addEventListener("beforeunload", handleUnload);

    return () => window.removeEventListener("beforeunload", handleUnload);
  }, [handleUnload]);
}
