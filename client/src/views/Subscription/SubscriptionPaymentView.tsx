import {
  Box,
  Button,
  Center,
  Container,
  FormControl,
  FormErrorMessage,
  FormLabel,
  Input,
  Spinner,
  Stack,
  useBreakpointValue,
} from "@chakra-ui/react";
import * as React from "react";
import { FiThumbsUp } from "react-icons/fi";
import { PromotionBanner } from "../../components/PromotionBanner";
import { PaymentElement } from "@stripe/react-stripe-js";
import { PaymentPeriod } from "../../model/subscriptions";
import {
  GetPaymentIntentResponse,
  initiatePayment,
} from "../../api/subscriptions";
import { useStripeContext } from "../../context/StripeContext";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ProcessLayout } from "../../layout/ProcessLayout";
import { Paths } from "../../routes";
import { StripeElementsWrapper } from "./components/StripeElementsWrapper";
import { useStripePayment } from "./hooks";
import { useApplicationContext } from "../../context/UserInfoContext";
import { PricingCard } from "./components/PricingCard";
import {
  generateFeaturesList,
  getUserFacingPlanDescription,
  getUserFacingPlanName,
} from "./components/common";
import { useIsDesktop } from "../../hooks/desktop";
import { useActionModal } from "../../components/ActionDialog";
import { setPageTitle } from "../../utilities/title";
import { formatCurrency } from "../../utilities/string";

export function HighLevelSubscriptionPaymentView() {
  const [queryParams] = useSearchParams();
  const [initiateSubscriptionResponse, setInitiateSubscriptionResponse] =
    React.useState<GetPaymentIntentResponse | undefined>();
  const appContext = useApplicationContext();
  const stripeContext = useStripeContext();
  const navigate = useNavigate();

  React.useEffect(() => {
    setPageTitle("Subscribe");
    loadPaymentInfo();
  }, []);

  React.useEffect(() => {
    const currentSubscription = appContext.subscription.current;
    if (currentSubscription !== null) {
      returnToSubscriptionSelect();
    }
  }, []);

  const period = queryParams.get("period") as any;
  const plan = queryParams.get("plan") as any;

  if (!period || !plan) {
    return null;
  }

  async function loadPaymentInfo() {
    const [success, response] = await initiatePayment(plan, period);
    if (success) {
      setInitiateSubscriptionResponse(response);
    } else {
      returnToSubscriptionSelect();
    }
  }

  let inner: React.ReactNode;

  if (
    !initiateSubscriptionResponse ||
    !stripeContext ||
    stripeContext.state.stripe === undefined ||
    stripeContext.state.stripe === null
  ) {
    inner = (
      <Center height="90vh">
        <Spinner size="xl" />
      </Center>
    );
  } else {
    inner = (
      <SubscriptionPaymentView
        clientSecret={initiateSubscriptionResponse.client_secret}
        percentOff={initiateSubscriptionResponse.percent_off}
        selectedPeriod={period}
        selectedPlan={plan}
        stripe={stripeContext.state.stripe}
        subscriptionResponse={initiateSubscriptionResponse}
      />
    );
  }

  function returnToSubscriptionSelect() {
    navigate(Paths.Subscription);
  }

  return (
    <ProcessLayout
      backButtonAction={returnToSubscriptionSelect}
      backButtonText="Return to app"
      title="Confirm Subscription"
    >
      {inner}
    </ProcessLayout>
  );
}

interface Props {
  subscriptionResponse: GetPaymentIntentResponse;
  selectedPlan: string;
  selectedPeriod: PaymentPeriod;
  clientSecret: string;
  stripe: NonNullable<ReturnType<typeof useStripeContext>["state"]["stripe"]>;
  percentOff?: number;
}

function SubscriptionPaymentView(props: Props) {
  const isDesktop = useIsDesktop();

  return (
    <StripeElementsWrapper
      clientSecret={props.clientSecret}
      stripe={props.stripe}
    >
      <Stack
        align="center"
        direction={useBreakpointValue(
          { base: "column", xl: "row" },
          { ssr: false },
        )}
        justify="center"
        pb={12}
        pt={6}
        px={isDesktop ? 6 : 3}
        spacing="10"
        width="100%"
      >
        <PriceSummaryView
          period={props.selectedPeriod}
          plan={props.selectedPlan}
          subscriptionResponse={props.subscriptionResponse}
        />
        <PaymentInfoColumn
          {...props}
          clientSecret={props.clientSecret}
          percentOff={props.percentOff}
        />
      </Stack>
    </StripeElementsWrapper>
  );
}

interface Props2 extends Props {
  clientSecret: string;
  percentOff?: number;
}

interface PriceSummaryViewProps {
  subscriptionResponse: GetPaymentIntentResponse;
  plan: string;
  period: PaymentPeriod;
}

function PriceSummaryView(props: PriceSummaryViewProps) {
  return (
    <PricingCard
      description={getUserFacingPlanDescription(props.plan)}
      disabled
      features={generateFeaturesList(props.subscriptionResponse.features)}
      monthly={props.period === "monthly"}
      name={getUserFacingPlanName(props.plan)}
      plan={props.plan}
      price={props.subscriptionResponse.price}
      salePrice={props.subscriptionResponse.sale_price}
      selected
    />
  );
}

export function PaymentInfoColumn(props: Props2) {
  const [cardholderName, setCardholderName] = React.useState("");
  const [touched, setTouched] = React.useState(false);

  const { showAlert } = useActionModal();

  const { stripeLoaded, paymentIntent, submitPayment, paymentLoading } =
    useStripePayment(props.clientSecret);

  if (!stripeLoaded) {
    return (
      <Center>
        <Spinner size="xl" />
      </Center>
    );
  }

  return (
    <Container margin={0} maxW="container.sm">
      <Box as="section">
        {props.percentOff && props.percentOff > 0 && (
          <PromotionBanner icon={FiThumbsUp} mb="6" title="Good timing!">
            You&apos;re saving{" "}
            {props.percentOff.toLocaleString(undefined, { style: "percent" })}{" "}
            off the normal price of PostDaddy!
          </PromotionBanner>
        )}
        <form
          id="payment-form"
          onSubmit={async (e: any) => {
            e.preventDefault();
            setTouched(true);
            const name = cardholderName.trim();
            if (name === "") {
              showAlert("Error", "Cardholder name is required.");
            } else {
              const error = await submitPayment(name);
              showAlert(
                "Error",
                error ??
                  "An error occurred submitting the payment. Please try again later.",
              );
            }
          }}
        >
          <Stack spacing={6}>
            <Stack spacing={2}>
              <FormControl isInvalid={touched && cardholderName.trim() === ""}>
                <FormLabel>Cardholder Name</FormLabel>
                <Input
                  autoCapitalize="off"
                  autoCorrect="off"
                  onChange={(e) => {
                    setCardholderName(e.target.value);
                    setTouched(true);
                  }}
                  placeholder="John Smith"
                  spellCheck="false"
                  value={cardholderName}
                />
                <FormErrorMessage>
                  Cardholder name is incomplete.
                </FormErrorMessage>
              </FormControl>
              <PaymentElement id="payment-element" />
            </Stack>
            <Button
              colorScheme="blue"
              id="submit"
              isLoading={paymentLoading || paymentIntent === undefined}
              type="submit"
            >
              Subscribe & Pay{" "}
              {formatCurrency(
                (paymentIntent?.amount ?? 0) / 100,
                paymentIntent?.currency ?? "usd",
              )}{" "}
              {paymentIntent?.currency.toUpperCase() ?? "USD"}
            </Button>
          </Stack>
        </form>
      </Box>
    </Container>
  );
}
