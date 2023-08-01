import clsx from "clsx";

import { Container } from "./Container";
import { PromotionBanner } from "@/components/PromotionBanner";
import { Paths } from "@/lib/paths";
import { FaStar } from "@react-icons/all-files/fa/FaStar";
import { Button } from "./Button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";

interface Plan {
  displayName: string;
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={clsx(
        "h-6 w-6 flex-none fill-current stroke-current",
        className,
      )}
    >
      <path
        d="M9.307 12.248a.75.75 0 1 0-1.114 1.004l1.114-1.004ZM11 15.25l-.557.502a.75.75 0 0 0 1.15-.043L11 15.25Zm4.844-5.041a.75.75 0 0 0-1.188-.918l1.188.918Zm-7.651 3.043 2.25 2.5 1.114-1.004-2.25-2.5-1.114 1.004Zm3.4 2.457 4.25-5.5-1.187-.918-4.25 5.5 1.188.918Z"
        strokeWidth={0}
      />
      <circle
        cx={12}
        cy={12}
        r={8.25}
        fill="none"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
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
  price: string;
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
      <p className="order-first font-display text-5xl font-light tracking-tight text-white">
        {price}
      </p>
      <ul
        role="list"
        className={clsx(
          "order-last mt-10 flex flex-col gap-y-3 text-sm",
          featured ? "text-white" : "text-slate-200",
        )}
      >
        {features.map((feature) => (
          <li key={feature} className="flex">
            <CheckIcon className={featured ? "text-white" : "text-slate-400"} />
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
  return (
    <section
      id="pricing"
      aria-label="Pricing"
      className="bg-slate-900 py-20 sm:py-32"
    >
      <Container>
        <PromotionBanner
          title="Save up to 40% off on PostDaddy for a limited time!"
          icon={FaStar}
          className="mx-4 mb-10 max-w-2xl  sm:mx-auto lg:max-w-none"
        >
          Available now through November 2023, get PostDaddy at introductory
          pricing for lifetime of your subscription when you sign up.
        </PromotionBanner>

        <div className="md:text-center">
          <h2 className="font-display text-3xl tracking-tight text-white sm:text-4xl">
            Pricing for all creators.
          </h2>
          <p className="mt-4 text-lg text-slate-400">
            From Reddit power-users to professional marketers, PostDaddy has a
            plan that fits your needs.
          </p>
        </div>
        <Tabs defaultValue="monthly">
          <TabsList className="mx-auto">
            <TabsTrigger value="monthly">Monthly</TabsTrigger>
            <TabsTrigger value="annual">Annual</TabsTrigger>
          </TabsList>
          <TabsContent value="monthly">
            <div className="mx-4 mt-16 grid max-w-2xl grid-cols-1 gap-y-10 sm:mx-auto lg:-mx-8 lg:max-w-none lg:grid-cols-3 xl:mx-0 xl:gap-x-8">
              <Plan
                name="Hobbyist"
                price="$15"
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
                price="$30"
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
                price="$50"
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
