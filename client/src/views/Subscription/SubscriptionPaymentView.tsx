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
  Text,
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
import { capitalize, formatCurrency, setPageTitle } from "../../utils";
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
      <Center height={"90vh"}>
        <Spinner size={"xl"} />
      </Center>
    );
  } else {
    inner = (
      <SubscriptionPaymentView
        subscriptionResponse={initiateSubscriptionResponse}
        clientSecret={initiateSubscriptionResponse.client_secret}
        percentOff={initiateSubscriptionResponse.percent_off}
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
      stripe={props.stripe}
      clientSecret={props.clientSecret}
    >
      <Stack
        direction={useBreakpointValue(
          { base: "column", xl: "row" },
          { ssr: false },
        )}
        justify={"center"}
        align={"center"}
        width={"100%"}
        px={isDesktop ? 6 : 3}
        pt={6}
        pb={12}
        spacing={"10"}
      >
        <PriceSummaryView
          plan={props.selectedPlan}
          period={props.selectedPeriod}
          subscriptionResponse={props.subscriptionResponse}
        />
        <PaymentInfoColumn
          {...props}
          percentOff={props.percentOff}
          clientSecret={props.clientSecret}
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
      name={getUserFacingPlanName(props.plan)}
      description={getUserFacingPlanDescription(props.plan)}
      features={generateFeaturesList(props.subscriptionResponse.features)}
      price={props.subscriptionResponse.price}
      salePrice={props.subscriptionResponse.sale_price}
      monthly={props.period === "monthly"}
      plan={props.plan}
      selected={true}
      disabled={true}
    />
  );
}

export function PaymentInfoColumn(props: Props2) {
  const [cardholderName, setCardholderName] = React.useState("");
  const [touched, setTouched] = React.useState(false);

  const { stripeLoaded, paymentIntent, submitPayment, paymentLoading } =
    useStripePayment(props.clientSecret);

  if (!stripeLoaded) {
    return (
      <Center>
        <Spinner size={"xl"} />
      </Center>
    );
  }

  return (
    <Container maxW={"container.sm"}>
      <Box as="section">
        {props.percentOff && props.percentOff > 0 && (
          <PromotionBanner mb="6" icon={FiThumbsUp} title="Good timing!">
            You're saving{" "}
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
              alert("Cardholder name is required.");
            } else {
              const error = await submitPayment(name);
              alert(error);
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
                  spellCheck="false"
                  placeholder="John Smith"
                  value={cardholderName}
                  onChange={(e) => {
                    setCardholderName(e.target.value);
                    setTouched(true);
                  }}
                />
                <FormErrorMessage>
                  Cardholder name is incomplete.
                </FormErrorMessage>
              </FormControl>
              <PaymentElement id="payment-element" />
            </Stack>
            <Button
              type="submit"
              colorScheme={"blue"}
              id="submit"
              isLoading={paymentLoading || paymentIntent === undefined}
            >
              Subscribe & Pay{" "}
              {formatCurrency(
                (paymentIntent?.amount ?? 0) / 100,
                paymentIntent?.currency ?? "usd",
              )}
            </Button>
          </Stack>
        </form>
      </Box>
    </Container>
  );
}
