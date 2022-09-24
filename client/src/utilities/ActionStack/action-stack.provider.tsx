import { Portal } from "@chakra-ui/react";
import React from "react";
import { actionStackStore } from "./action-stack.store";

interface ActionStackProviderProps {
  children: React.ReactNode;
}

export const ActionStackProvider = (props: ActionStackProviderProps) => {
  const state = React.useSyncExternalStore(
    actionStackStore.subscribe,
    actionStackStore.getState,
    actionStackStore.getState
  );

  const length = state.items.length;

  const currentDialog = length > 0 ? state.items[length - 1] : null;

  React.useEffect(() => {
    state.items.forEach((item) => {
      if (item.closeRequested) {
        actionStackStore.removeItem(item.id);
      }
    });
  }, [length]);

  return (
    <>
      {props.children}
      <Portal>{currentDialog?.element}</Portal>
    </>
  );
};
