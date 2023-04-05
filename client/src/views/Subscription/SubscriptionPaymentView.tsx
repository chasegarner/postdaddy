import {
  Box,
  Button,
  Center,
  Container,
  Spinner,
  Stack,
  Text,
  useBreakpointValue,
} from "@chakra-ui/react";
import * as React from "react";
import { FiThumbsUp } from "react-icons/fi";
import { NiceBanner } from "../../components/NiceBanner";
import { PaymentElement } from "@stripe/react-stripe-js";
import { PaymentPeriod, SubscriptionPlan } from "../../model/subscriptions";
import { initiatePayment } from "../../api/subscriptions";
import { useStripeContext } from "../../context/StripeContext";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ProcessLayout } from "../../layout/ProcessLayout";
import { Paths } from "../../routes";
import { formatCurrency, setPageTitle } from "../../utils";
import { StripeElementsWrapper } from "./components/StripeElementsWrapper";
import { useStripePayment } from "./hooks";
import { useApplicationContext } from "../../context/UserInfoContext";

export function HighLevelSubscriptionPaymentView() {
  const [queryParams] = useSearchParams();
  const [clientSecret, setClientSecret] = React.useState<string | undefined>();
  const appContext = useApplicationContext();
  const stripeContext = useStripeContext();
  const navigate = useNavigate();

  React.useEffect(() => {
    setPageTitle("Subscribe");
    loadPaymentInfo();
  }, []);

  const period = queryParams.get("period") as any;
  const plan = queryParams.get("plan") as any;

  if (!period || !plan) {
    return <></>;
  }

  React.useEffect(() => {
    const currentSubscription = appContext.subscription.current;
    if (currentSubscription !== null) {
      returnToSubscriptionSelect();
    }
  }, []);

  async function loadPaymentInfo() {
    const [success, response] = await initiatePayment(plan, period);
    if (success) {
      setClientSecret(response.client_secret);
    } else {
      returnToSubscriptionSelect();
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
        selectedPlan={plan}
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
  selectedPlan: SubscriptionPlan;
  selectedPeriod: PaymentPeriod;
  clientSecret: string;
  stripe: NonNullable<ReturnType<typeof useStripeContext>["state"]["stripe"]>;
}

function SubscriptionPaymentView(props: Props) {
  return (
    <StripeElementsWrapper
      stripe={props.stripe}
      clientSecret={props.clientSecret}
    >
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
    </StripeElementsWrapper>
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
  const {
    stripeLoaded,
    paymentIntent,
    submitPayment,
    paymentLoading,
    message,
  } = useStripePayment(props.clientSecret);

  if (!stripeLoaded) {
    return (
      <Center>
        <Spinner size={"xl"} />
      </Center>
    );
  }

  return (
    <Container maxW={"container.sm"}>
      <Box as="section" pt="10">
        <NiceBanner mb="6" icon={FiThumbsUp} title="Good timing!">
          You're saving X percent on PostDaddy!
        </NiceBanner>
        <form id="payment-form" onSubmit={submitPayment}>
          <Stack spacing={6}>
            <PaymentElement id="payment-element" />
            <Button
              type="submit"
              colorScheme={"blue"}
              id="submit"
              isLoading={paymentLoading || paymentIntent === undefined}
            >
              Subscribe & Pay{" "}
              {formatCurrency(
                (paymentIntent?.amount ?? 0) / 100,
                paymentIntent?.currency ?? "usd"
              )}
            </Button>
            {/* Show any error or success messages */}
            {message && <div id="payment-message">{message}</div>}
          </Stack>
        </form>
      </Box>
    </Container>
  );
}
