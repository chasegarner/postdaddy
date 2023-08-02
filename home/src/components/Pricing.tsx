import React from "react";
import clsx from "clsx";

import { Container } from "./Container";
import { PromotionBanner } from "@/components/PromotionBanner";
import { Paths } from "@/lib/paths";
import { FaStar } from "@react-icons/all-files/fa/FaStar";
import { FaRegCheckCircle } from "@react-icons/all-files/fa/FaRegCheckCircle";
import { Button } from "./Button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { capitalize, formatCurrency } from "@/lib/utils";
import {
  GetSubscriptionPricesResponse,
  loadPricingData,
  type PaymentPeriod,
  type Price,
} from "@/scripts/pricing";

interface Plan {
  displayName: string;
}

function PriceDisplay({
  price,
  salePrice,
  period,
}: {
  price: Price;
  salePrice?: Price;
  period: PaymentPeriod;
}) {
  const activePrice = salePrice ?? price;

  return (
    <div className="order-first flex flex-row items-end gap-0.5">
      <p className="font-display text-5xl font-light text-white">
        {formatCurrency(activePrice.amount, activePrice.currency, 0)}
      </p>
      <p className="font-display text-xl text-white">
        {period === "monthly" ? "/month" : "/year"}
      </p>
      {salePrice && (
        <s className="ml-6 font-display text-4xl font-light text-white">
          {formatCurrency(price.amount, price.currency, 0)}
        </s>
      )}
    </div>
  );
}

function Plan({
  name,
  price,
  description,
  href,
  features,
  featured = false,
}: {
  name: string;
  price: number;
  description: string;
  href: string;
  features: string[];
  featured?: boolean;
}) {
  return (
    <section
      className={clsx(
        "flex flex-col rounded-3xl px-6 sm:px-8",
        featured ? "order-first bg-blue-600 py-8 lg:order-none" : "lg:py-8",
      )}
    >
      <h3 className="mt-5 font-display text-lg text-white">{name}</h3>
      <p
        className={clsx(
          "mt-2 text-base",
          featured ? "text-white" : "text-slate-400",
        )}
      >
        {description}
      </p>
      <PriceDisplay
        price={{ currency: "USD", amount: price }}
        salePrice={{ currency: "USD", amount: price }}
        period="monthly"
      />
      <ul
        role="list"
        className={clsx(
          "order-last mt-10 flex flex-col gap-y-3 text-sm",
          featured ? "text-white" : "text-slate-200",
        )}
      >
        {features.map((feature) => (
          <li key={feature} className="flex items-center">
            <FaRegCheckCircle
              className={clsx(
                "h-4 w-4 flex-none fill-current stroke-current",
                featured ? "text-white" : "text-slate-400",
              )}
            />
            <span className="ml-4">{feature}</span>
          </li>
        ))}
      </ul>
      <Button
        href={href}
        variant={featured ? "solid" : "outline"}
        color="white"
        className="mt-8"
        aria-label={`Get started with the ${name} plan for ${price}`}
      >
        Get started
      </Button>
    </section>
  );
}

export function Pricing() {
  const [paymentPeriod, setPaymentPeriod] =
    React.useState<PaymentPeriod>("monthly");
  const [pricingData, setPricingData] = React.useState<
    GetSubscriptionPricesResponse | "error" | undefined
  >();

  async function loadData() {
    const [success, data] = await loadPricingData();

    if (success) {
      setPricingData(data);
    } else {
      setPricingData("error");
    }
  }

  React.useEffect(() => {
    loadData();
  }, []);

  if (pricingData === "error" || pricingData === undefined) {
    return <div></div>;
  }

  const knownSubscriptionTypes = Object.entries(
    pricingData.subscriptions.prices.annual,
  ).map(([type, price]) => type);

  return (
    <section
      id="pricing"
      aria-label="Pricing"
      className="bg-slate-900 py-20 sm:py-32"
    >
      <Container>
        <div className="md:text-center">
          <h2 className="font-display text-3xl tracking-tight text-white sm:text-4xl">
            Pricing for all creators.
          </h2>
          <p className="mt-4 text-lg text-slate-400">
            From Reddit power-users to professional marketers, PostDaddy has a
            plan that fits your needs.
          </p>
        </div>
        <Tabs
          value={paymentPeriod}
          onValueChange={(value) => setPaymentPeriod(value as PaymentPeriod)}
        >
          <div className="mt-6 flex items-center justify-center">
            <TabsList variant={"dark"} className="mx-auto">
              <TabsTrigger variant={"dark"} value="monthly">
                Monthly Billing
              </TabsTrigger>
              <TabsTrigger variant={"dark"} value="annual">
                Annual Billing
              </TabsTrigger>
            </TabsList>
          </div>
          <PromotionBanner
            title="Save up to 40% on PostDaddy for a limited time!"
            icon={FaStar}
            className="mx-4 mt-8 max-w-2xl  sm:mx-auto lg:max-w-none"
          >
            Available now through November 2023, get PostDaddy at introductory
            pricing for lifetime of your subscription when you sign up.
          </PromotionBanner>
          <TabsContent value="monthly">
            <div className="mx-4 mt-8 grid max-w-2xl grid-cols-1 gap-y-10 sm:mx-auto lg:-mx-8 lg:max-w-none lg:grid-cols-3 xl:mx-0 xl:gap-x-8">
              <Plan
                name="Hobbyist"
                price={15}
                description="Ideal for basic self-promotion or for Reddit power users."
                href={Paths.SignUp}
                features={[
                  "Schedule up to 150 posts",
                  "Connect up to 2 Reddit accounts",
                  "Generate unique URLs for all content posts",
                  "Priority support until 2024 (then basic support)",
                ]}
              />
              <Plan
                featured
                name="Professional"
                price={30}
                description="Recommended for growing and monitizing a personal brand through Reddit."
                href={Paths.SignUp}
                features={[
                  "Schedule up to 500 posts",
                  "Connect up to 3 Reddit accounts",
                  "Generate unique URLs for all content posts",
                  "Priority support until 2024 (then basic support)",
                ]}
              />
              <Plan
                name="Small business"
                price={50}
                description="Great for managing and promoting multiple brands on Reddit."
                href={Paths.SignUp}
                features={[
                  "Schedule up to 2,500 posts",
                  "Connect up to 10 Reddit accounts",
                  "Generate unique URLs for all content posts",
                  "Priority support",
                ]}
              />
            </div>
          </TabsContent>
          <TabsContent value="password">Change your password here.</TabsContent>
        </Tabs>
      </Container>
    </section>
  );
}

function getUserFacingPlanName(planName: string) {
  return planNamesToUserFacingNames[planName] ?? capitalize(planName);
}

const planNamesToUserFacingNames: Record<string, string> = {
  basic: "Hobbyist",
  standard: "Professional",
  premium: "Small Business",
};
