import React from "react";
import { loadStripe, Stripe } from "@stripe/stripe-js";

interface StripeState {
  stripe: Stripe | null | undefined;
}

interface LoadAction {
  type: "load";
  stripe: Stripe | null;
}

type Action = LoadAction;
type Dispatch = (action: Action) => void;

function stripeReducer(state: StripeState, action: Action): StripeState {
  switch (action.type) {
    case "load": {
      return {
        ...state,
        stripe: action.stripe,
      };
    }
  }
}

const StripeContext = React.createContext<
  { state: StripeState; dispatch: Dispatch } | undefined
>(undefined);

export function useStripeContext() {
  const context = React.useContext(StripeContext);
  if (context === undefined) {
    throw new Error("useStripe must be used within a StripeProvider");
  }
  return context;
}

interface Props {
  children: React.ReactNode;
}

export function StripeProvider({ children }: Props) {
  const [state, dispatch] = React.useReducer(stripeReducer, {
    stripe: undefined,
  });
  const value = React.useMemo(() => ({ state, dispatch }), [state, dispatch]);
  return (
    <StripeContext.Provider value={value}>{children}</StripeContext.Provider>
  );
}

export async function loadStripeContext(dispatch: Dispatch) {
  if (STRIPE_PUBLISHABLE_KEY === null) {
    dispatch({ type: "load", stripe: null });
    return false;
  }

  const stripeValue = await loadStripe(STRIPE_PUBLISHABLE_KEY);
  dispatch({ type: "load", stripe: stripeValue });

  return stripeValue !== null;
}
