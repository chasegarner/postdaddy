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
  SubscriptionFeatures,
  type PaymentPeriod,
  type Price,
} from "@/scripts/pricing";
import { Skeleton } from "./ui/skeleton";

interface Plan {
  displayName: string;
}

function PriceDisplay({
  price,
  salePrice,
  period,
}: {
  price: Price;
  salePrice: Price | undefined;
  period: PaymentPeriod;
}) {
  const activePrice = salePrice ?? price;

  return (
    <div className="order-first flex flex-row items-end gap-0.5">
      <p className="font-display text-5xl font-light text-white">
        {formatCurrency(activePrice.amount / 100, activePrice.currency, 0)}
      </p>
      <p className="font-display text-xl text-white">
        {period === "monthly" ? "/month" : "/year"}
      </p>
      {salePrice && (
        <s className="ml-6 font-display text-4xl font-light text-white">
          {formatCurrency(price.amount / 100, price.currency, 0)}
        </s>
      )}
    </div>
  );
}

function Plan({
  name,
  price,
  salePrice,
  description,
  href,
  features,
  period,
  featured = false,
}: {
  name: string;
  price: Price;
  salePrice: Price | undefined;
  description: string;
  href: string;
  features: string[];
  period: PaymentPeriod;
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
      <PriceDisplay price={price} salePrice={salePrice} period={period} />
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

function SkeletonPlan({ featured = false }: { featured?: boolean }) {
  return (
    <section
      className={clsx(
        "flex flex-col rounded-3xl px-6 sm:px-8",
        featured ? "order-first bg-blue-600 py-8 lg:order-none" : "lg:py-8",
      )}
    >
      <Skeleton className="mt-5 h-6 w-32 rounded-lg" />
      <div className="mt-4 flex flex-col gap-2">
        <Skeleton className="h-4 w-72 rounded-md" />
        <Skeleton className="h-4 w-72 rounded-md" />
      </div>
      <div className="order-first flex flex-row items-end gap-0.5">
        <Skeleton className="h-12 w-20 rounded-lg" />
        <p className="font-display text-xl text-white">/month</p>
      </div>
      <ul
        role="list"
        className={clsx(
          "order-last mt-10 flex flex-col gap-y-3 text-sm",
          featured ? "text-white" : "text-slate-200",
        )}
      >
        <li className="flex items-center">
          <FaRegCheckCircle
            className={clsx(
              "h-4 w-4 flex-none fill-current stroke-current",
              featured ? "text-white" : "text-slate-400",
            )}
          />
          <Skeleton className="ml-4 h-4 w-72 rounded-md" />
          <Skeleton className="ml-4 h-4 w-72 rounded-md" />
        </li>
        <li className="flex items-center">
          <FaRegCheckCircle
            className={clsx(
              "h-4 w-4 flex-none fill-current stroke-current",
              featured ? "text-white" : "text-slate-400",
            )}
          />
          <Skeleton className="ml-4 h-4 w-72 rounded-md" />
        </li>
        <li className="flex items-center">
          <FaRegCheckCircle
            className={clsx(
              "h-4 w-4 flex-none fill-current stroke-current",
              featured ? "text-white" : "text-slate-400",
            )}
          />
          <Skeleton className="ml-4 h-4 w-72 rounded-md" />
          <Skeleton className="ml-4 h-4 w-72 rounded-md" />
          <Skeleton className="ml-4 h-4 w-72 rounded-md" />
        </li>
      </ul>
      <Button
        href={Paths.SignUp}
        variant={featured ? "solid" : "outline"}
        color="white"
        className="mt-8"
      >
        Get started
      </Button>
    </section>
  );
}

export function Pricing() {
  const [paymentPeriod, setPaymentPeriod] =
    React.useState<PaymentPeriod>("monthly");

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
          <InnerPricing />
        </Tabs>
      </Container>
    </section>
  );
}

function InnerPricing() {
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
    return (
      <>
        <TabsContent value="monthly">
          <div className="mx-4 mt-12 grid max-w-2xl grid-cols-1 gap-y-10 sm:mx-auto lg:-mx-8 lg:max-w-none lg:grid-cols-3 xl:mx-0 xl:gap-x-8">
            <SkeletonPlan />
            <SkeletonPlan featured />
            <SkeletonPlan />
          </div>
        </TabsContent>
        <TabsContent value="annual">
          <div className="mx-4 mt-12 grid max-w-2xl grid-cols-1 gap-y-10 sm:mx-auto lg:-mx-8 lg:max-w-none lg:grid-cols-3 xl:mx-0 xl:gap-x-8">
            <SkeletonPlan />
            <SkeletonPlan featured />
            <SkeletonPlan />
          </div>
        </TabsContent>
      </>
    );
  }

  const knownSubscriptionTypes = Object.entries(
    pricingData.subscriptions.prices.annual,
  ).map(([type]) => type);

  return (
    <>
      {pricingData.subscriptions.sale && (
        <PromotionBanner
          title={pricingData.subscriptions.sale.info.title}
          icon={FaStar}
          className="mx-4 mt-8 max-w-2xl  sm:mx-auto lg:max-w-none"
        >
          {pricingData.subscriptions.sale.info.description}
        </PromotionBanner>
      )}
      <TabsContent value="monthly">
        <div className="mx-4 mt-12 grid max-w-2xl grid-cols-1 gap-y-10 sm:mx-auto lg:-mx-8 lg:max-w-none lg:grid-cols-3 xl:mx-0 xl:gap-x-8">
          {knownSubscriptionTypes.map((planName) => (
            <Plan
              key={`monthly-${planName}`}
              featured={planName === "standard"}
              price={pricingData.subscriptions.prices.monthly[planName]!}
              salePrice={
                pricingData.subscriptions.sale?.prices.monthly[planName]
              }
              name={getUserFacingPlanName(planName)}
              description={getUserFacingPlanDescription(planName)}
              href={Paths.SignUp}
              features={generateFeaturesList(
                pricingData.subscriptions.features[planName],
              )}
              period="monthly"
            />
          ))}
        </div>
      </TabsContent>
      <TabsContent value="annual">
        <div className="mx-4 mt-12 grid max-w-2xl grid-cols-1 gap-y-10 sm:mx-auto lg:-mx-8 lg:max-w-none lg:grid-cols-3 xl:mx-0 xl:gap-x-8">
          {knownSubscriptionTypes.map((planName) => (
            <Plan
              key={`annual-${planName}`}
              featured={planName === "standard"}
              price={pricingData.subscriptions.prices.annual[planName]!}
              salePrice={
                pricingData.subscriptions.sale?.prices.annual[planName]
              }
              name={getUserFacingPlanName(planName)}
              description={getUserFacingPlanDescription(planName)}
              href={Paths.SignUp}
              features={generateFeaturesList(
                pricingData.subscriptions.features[planName],
              )}
              period="annual"
            />
          ))}
        </div>
      </TabsContent>
    </>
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

function getUserFacingPlanDescription(planName: string) {
  return (
    planNamesToUserFacingDescriptions[planName] ??
    "(Plan description unavailable.)"
  );
}

const planNamesToUserFacingDescriptions: Record<string, string> = {
  basic: "Ideal for basic self-promotion or for Reddit power users.",
  standard:
    "Recommended for growing and monitizing a personal brand through Reddit.",
  premium: "Great for managing and promoting multiple brands on Reddit.",
};

export function generateFeaturesList(
  features: SubscriptionFeatures | undefined,
) {
  if (features === undefined) {
    return [];
  }
  return [
    features.monthly_posts === null
      ? `Schedule unlimited posts`
      : `Schedule up to ${features.monthly_posts.toLocaleString()} posts`,
    features.reddit_accounts === null
      ? `Connect unlimited Reddit accounts`
      : `Connect up to ${features.reddit_accounts.toLocaleString()} Reddit accounts`,
    "Generate unique URLs for all content posts",
    features.support === "none"
      ? "No support"
      : features.support === "basic"
      ? "Priority support until 2024 (then basic support)"
      : "Priority support",
  ];
}
