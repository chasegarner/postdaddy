import { Elements } from "@stripe/react-stripe-js";
import { Appearance, StripeElementsOptions } from "@stripe/stripe-js";
import React from "react";

interface Props {
  stripe: any;
  clientSecret?: string;
  children: React.ReactNode;
}

export function StripeElementsWrapper(props: Props) {
  // Initialize an instance of stripe.
  const appearance: Appearance = {
    theme: "stripe",
  };

  const options: StripeElementsOptions = {
    clientSecret: props.clientSecret,
    appearance,
  };

  return (
    <Elements options={options} stripe={props.stripe}>
      {props.children}
    </Elements>
  );
}
