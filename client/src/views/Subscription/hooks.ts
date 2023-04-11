import { useEffect, useState } from "react";
import { PaymentIntent } from "@stripe/stripe-js";
import { useStripe, useElements } from "@stripe/react-stripe-js";
import { Paths } from "../../routes";

export function useStripePayment(clientSecret: string) {
  const stripe = useStripe();
  const elements = useElements();
  const [message, setMessage] = useState<string | undefined>();
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentIntent, setPaymentIntent] = useState<
    PaymentIntent | undefined
  >();

  useEffect(() => {
    if (!stripe) {
      return;
    }

    if (!clientSecret) {
      return;
    }

    stripe.retrievePaymentIntent(clientSecret).then(({ paymentIntent }) => {
      setPaymentIntent(paymentIntent);
      if (paymentIntent === undefined) {
        return;
      }
      switch (paymentIntent.status) {
        case "succeeded":
          setMessage("Payment succeeded!");
          break;
        case "processing":
          setMessage("Your payment is processing.");
          break;
        case "requires_payment_method":
          setMessage("Please enter your payment details to continue.");
          break;
        default:
          setMessage("Something went wrong.");
          break;
      }
    });
  }, [stripe]);

  const submitPayment = async (e: any) => {
    e.preventDefault();

    if (!stripe || !elements) {
      // Stripe.js has not yet loaded.
      // Make sure to disable form submission until Stripe.js has loaded.
      return;
    }

    setPaymentLoading(true);

    const baseUrl = window.location.protocol + "//" + window.location.host;

    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: baseUrl + Paths.ConfirmSubscription,
      },
    });

    if (error.type === "card_error" || error.type === "validation_error") {
      setMessage(error.message);
    } else {
      setMessage("An unexpected error occurred.");
    }

    setPaymentLoading(false);
  };

  const stripeLoaded = stripe && elements;

  return {
    submitPayment,
    paymentLoading,
    message,
    paymentIntent,
    stripeLoaded,
  };
}
