interface Dialog {
  element: JSX.Element;
  id: number;
  closeRequested: boolean;
}

interface ActionStackState {
  items: Dialog[];
}

const initialState: ActionStackState = {
  items: [],
};

type ActionStackStore = {
  getState: () => ActionStackState;
  subscribe: (onStoreChange: () => void) => () => void;
  push: (newItem: Dialog) => void;
  closeItem: (id: number) => void;
  removeItem: (id: number) => void;
};

export const actionStackStore = createStore(initialState);

function createStore(initialState: ActionStackState): ActionStackStore {
  let state = initialState;
  const listeners = new Set<() => void>();

  const setState = (
    setStateFn: (values: ActionStackState) => ActionStackState
  ) => {
    state = setStateFn(state);
    listeners.forEach((l) => l());
  };

  return {
    getState: () => state,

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

    closeItem: (id) => {
      setState((prevState) => ({
        items: prevState["items"].map((item) => {
          if (item.id === id) {
            return {
              ...item,
              closeRequested: true,
            };
          }
          return { ...item };
        }),
      }));
    },

    removeItem: (id) => {
      setState((prevState) => ({
        items: [...prevState["items"].filter((dialog) => dialog.id !== id)],
      }));
    },
  };
}
