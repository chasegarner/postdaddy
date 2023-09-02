import React from "react";
import { actionStackStore } from "./action-stack.store";

interface ActionStackProviderProps {
  children: React.ReactNode;
}

export function ActionStackProvider(props: ActionStackProviderProps) {
  const state = React.useSyncExternalStore(
    actionStackStore.subscribe,
    actionStackStore.getState,
    actionStackStore.getState,
  );

  const length = state.items.length;

  return (
    <>
      {props.children}
      {state.items.map((element) => element.element)}
    </>
  );
}
