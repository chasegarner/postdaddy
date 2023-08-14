import { useEffect, useState } from "react";
import { PaymentIntent } from "@stripe/stripe-js";
import { useStripe, useElements } from "@stripe/react-stripe-js";
import { Paths } from "../../routes";

export function useStripePayment(clientSecret: string) {
  const stripe = useStripe();
  const elements = useElements();
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentIntent, setPaymentIntent] = useState<
    PaymentIntent | undefined
  >();

  useEffect(() => {
    if (!clientSecret) {
      return;
    }
    loadPaymentIntent();
  }, [stripe]);

  async function loadPaymentIntent() {
    if (!stripe) {
      return;
    }

    const paymentIntent = await stripe.retrievePaymentIntent(clientSecret);
    setPaymentIntent(paymentIntent.paymentIntent);
  }

  const submitPayment = async (customerName: string) => {
    if (!stripe || !elements) {
      // Stripe.js has not yet loaded.
      // Make sure to disable form submission until Stripe.js has loaded.
      return;
    }

    setPaymentLoading(true);

    const baseUrl = `${window.location.protocol}//${window.location.host}`;

    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: baseUrl + Paths.ConfirmSubscription,
        payment_method_data: {
          billing_details: {
            name: customerName,
          },
        },
      },
    });

    setPaymentLoading(false);

    if (error.type === "card_error" || error.type === "validation_error") {
      return error.message;
    }
    return "An unexpected error occurred.";
  };

  const stripeLoaded = stripe && elements;

  return {
    submitPayment,
    paymentLoading,
    paymentIntent,
    stripeLoaded,
  };
}
