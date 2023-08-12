interface Dialog {
  element: JSX.Element;
  id: number;
}

interface ActionStackState {
  items: Dialog[];
}

const initialState: ActionStackState = {
  items: [],
};

type ActionStackStore = {
  getState: () => ActionStackState;
  getNextKey: () => number;
  subscribe: (onStoreChange: () => void) => () => void;
  push: (newItem: Dialog) => void;
  removeItem: (id: number) => void;
};

export const actionStackStore = createStore(initialState);

let key = 0;

function createStore(initialState: ActionStackState): ActionStackStore {
  let state = initialState;
  const listeners = new Set<() => void>();

  const setState = (
    setStateFn: (values: ActionStackState) => ActionStackState,
  ) => {
    state = setStateFn(state);
    listeners.forEach((l) => l());
  };

  return {
    getState: () => state,

    getNextKey: () => {
      const currentKey = key;
      key += 1;
      return currentKey;
    },

    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        // Delete all toasts on unmount
        setState(() => initialState);
        listeners.delete(listener);
      };
    },

    push: (dialog) => {
      setState((previous) => {
        return { items: [...previous["items"], dialog] };
      });
    },

    removeItem: (id) => {
      setState((prevState) => ({
        items: [...prevState["items"].filter((dialog) => dialog.id !== id)],
      }));
    },
  };
}
