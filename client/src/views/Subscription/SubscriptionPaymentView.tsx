import {
  Box,
  Button,
  Center,
  Container,
  Spinner,
  Stack,
  Text,
  useBreakpointValue,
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
import {
  Appearance,
  PaymentIntent,
  StripeElementsOptions,
} from "@stripe/stripe-js";
import { PaymentPeriod, SubscriptionTier } from "../../model/subscriptions";
import { initiatePayment } from "../../api/subscriptions";
import { useStripeContext } from "../../context/StripeContext";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ProcessLayout } from "../../layout/ProcessLayout";
import { Paths } from "../../routes";
import { setPageTitle } from "../../utils";

export function HighLevelSubscriptionPaymentView() {
  const [queryParams] = useSearchParams();
  const [clientSecret, setClientSecret] = React.useState<string | undefined>();
  const stripeContext = useStripeContext();
  const navigate = useNavigate();

  React.useEffect(() => {
    setPageTitle("Subscribe");
    loadPaymentInfo();
  }, []);

  const period = queryParams.get("period") as any;
  const tier = queryParams.get("tier") as any;

  if (!period || !tier) {
    return <></>;
  }

  async function loadPaymentInfo() {
    const [success, response] = await initiatePayment(tier, period);
    if (success) {
      setClientSecret(response.client_secret);
    } else {
      alert("Oh no!");
    }
  }

  let inner: React.ReactNode;

  if (
    !clientSecret ||
    !stripeContext ||
    stripeContext.state.stripe === undefined ||
    stripeContext.state.stripe === null
  ) {
    inner = (
      <Center height={"90vh"}>
        <Spinner size={"xl"} />
      </Center>
    );
  } else {
    inner = (
      <SubscriptionPaymentView
        clientSecret={clientSecret}
        stripe={stripeContext.state.stripe}
        selectedTier={tier}
        selectedPeriod={period}
      />
    );
  }

  function returnToSubscriptionSelect() {
    navigate(Paths.Subscription);
  }

  return (
    <ProcessLayout
      title={"Confirm Subscription"}
      backButtonText="Return to app"
      backButtonAction={returnToSubscriptionSelect}
    >
      {inner}
    </ProcessLayout>
  );
}

interface Props {
  selectedTier: SubscriptionTier;
  selectedPeriod: PaymentPeriod;
  clientSecret: string;
  stripe: NonNullable<ReturnType<typeof useStripeContext>["state"]["stripe"]>;
}

function SubscriptionPaymentView(props: Props) {
  // Initialize an instance of stripe.
  const appearance: Appearance = {
    theme: "stripe",
  };

  const options: StripeElementsOptions = {
    clientSecret: props.clientSecret,
    appearance,
  };

  const inner = (
    <Stack
      flexDir={useBreakpointValue(
        { base: "column", xl: "row" },
        { ssr: false }
      )}
      justify={"center"}
      width={"100%"}
    >
      <PriceSummaryView />
      <PaymentInfoColumn {...props} clientSecret={props.clientSecret} />
    </Stack>
  );

  return (
    <Elements options={options} stripe={props.stripe}>
      {inner}
    </Elements>
  );
}

interface Props2 extends Props {
  clientSecret: string;
}

function PriceSummaryView() {
  return (
    <Stack>
      <Text>This is where the price summary will go...</Text>
    </Stack>
  );
}

export function PaymentInfoColumn(props: Props2) {
  const stripe = useStripe();
  const elements = useElements();

  const [message, setMessage] = React.useState<string | undefined>();
  const [loading, setLoading] = React.useState(false);
  const [paymentIntent, setPaymentIntent] = React.useState<
    PaymentIntent | undefined
  >();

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

    console.log("Submitting payment...");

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

  const formatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: paymentIntent?.currency ?? "USD",
  });

  return (
    <Container maxW={"container.sm"}>
      <Box as="section" bg={mode("gray.50", "gray.800")} pt="10">
        <NiceBanner boxProps={{ mb: 6 }} icon={FiThumbsUp} title="Good timing!">
          You're saving X percent on PostDaddy!
        </NiceBanner>
        <form id="payment-form" onSubmit={handleSubmit}>
          <Stack spacing={6}>
            <PaymentElement id="payment-element" />
            <Button
              type="submit"
              colorScheme={"blue"}
              id="submit"
              isLoading={loading || paymentIntent === undefined}
            >
              Subscribe & Pay{" "}
              {formatter.format((paymentIntent?.amount ?? 0) / 100)}
            </Button>
            <Text>
              Your subscription will renew every month on the 31st. You can
              cancel your subscription any time in Subscription settings.
            </Text>
            {/* Show any error or success messages */}
            {message && <div id="payment-message">{message}</div>}
          </Stack>
        </form>
      </Box>
    </Container>
  );
}
