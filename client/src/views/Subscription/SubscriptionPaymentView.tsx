import {
  Box,
  Button,
  Center,
  Spinner,
  Stack,
  useColorModeValue as mode,
} from "@chakra-ui/react";
import * as React from "react";
import { FiThumbsUp } from "react-icons/fi";
import { NiceBanner } from "../../components/NiceBanner";
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import { Appearance, StripeElementsOptions } from "@stripe/stripe-js";
import { PaymentPeriod, SubscriptionTier } from "../../model/subscriptions";
import { getPaymentIntent } from "../../api/subscriptions";
import { useStripeContext } from "../../context/StripeContext";
import { useSearchParams } from "react-router-dom";

interface Props {
  selectedTier: SubscriptionTier;
  selectedPeriod: PaymentPeriod;
}

export function HighLevelSubscriptionPaymentView() {
  const [queryParams] = useSearchParams();
  const period = queryParams.get("period") as any;
  const tier = queryParams.get("tier") as any;

  if (!period || !tier) {
    return <></>;
  }

  return (
    <SubscriptionPaymentView selectedTier={tier} selectedPeriod={period} />
  );
}

export function SubscriptionPaymentView(props: Props) {
  async function loadPaymentIntent() {
    const [success, response] = await getPaymentIntent(
      props.selectedTier,
      props.selectedPeriod
    );
    if (success) {
      setClientSecret(response.client_secret);
    } else {
      alert("Oh no!");
    }
  }

  const [clientSecret, setClientSecret] = React.useState<string | undefined>();

  React.useEffect(() => {
    loadPaymentIntent();
  }, []);

  // Initialize an instance of stripe.
  const stripeContext = useStripeContext();
  const appearance: Appearance = {
    theme: "stripe",
  };

  const options: StripeElementsOptions = {
    clientSecret,
    appearance,
  };

  if (
    stripeContext.state.stripe === null ||
    stripeContext.state.stripe === undefined
  ) {
    return null;
  }

  if (clientSecret === undefined) {
    return (
      <Center height={"90vh"}>
        <Spinner size={"xl"} />
      </Center>
    );
  }

  return (
    <Elements options={options} stripe={stripeContext.state.stripe}>
      <SubscriptionPaymentViewInner
        {...props}
        clientSecret={clientSecret}
      ></SubscriptionPaymentViewInner>
    </Elements>
  );
}

interface Props2 extends Props {
  clientSecret: string;
}

export function SubscriptionPaymentViewInner(props: Props2) {
  const stripe = useStripe();
  const elements = useElements();

  const [message, setMessage] = React.useState<string | undefined>();
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!stripe) {
      return;
    }

    if (!props.clientSecret) {
      return;
    }

    stripe
      .retrievePaymentIntent(props.clientSecret)
      .then(({ paymentIntent }) => {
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
            setMessage("Your payment was not successful, please try again.");
            break;
          default:
            setMessage("Something went wrong.");
            break;
        }
      });
  }, [stripe]);

  const handleSubmit = async (e: any) => {
    e.preventDefault();

    if (!stripe || !elements) {
      // Stripe.js has not yet loaded.
      // Make sure to disable form submission until Stripe.js has loaded.
      return;
    }

    setLoading(true);

    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        // Make sure to change this to your payment completion page
        return_url: "http://app.postdaddy.internal:8081",
      },
    });

    // This point will only be reached if there is an immediate error when
    // confirming the payment. Otherwise, your customer will be redirected to
    // your `return_url`. For some payment methods like iDEAL, your customer will
    // be redirected to an intermediate site first to authorize the payment, then
    // redirected to the `return_url`.
    if (error.type === "card_error" || error.type === "validation_error") {
      setMessage(error.message);
    } else {
      setMessage("An unexpected error occurred.");
    }

    setLoading(false);
  };

  if (!stripe || !elements) {
    return (
      <Center>
        <Spinner size={"xl"} />
      </Center>
    );
  }

  return (
    <Box as="section" bg={mode("gray.50", "gray.800")} pt="10">
      <NiceBanner boxProps={{ mb: 6 }} icon={FiThumbsUp} title="Good timing!">
        You're saving X percent on PostDaddy!
      </NiceBanner>
      <form id="payment-form" onSubmit={handleSubmit}>
        <Stack spacing={6}>
          <PaymentElement id="payment-element" />
          <Button colorScheme={"blue"} id="submit" isLoading={loading}>
            Pay now
          </Button>
          {/* Show any error or success messages */}
          {message && <div id="payment-message">{message}</div>}
        </Stack>
      </form>
    </Box>
  );
}
