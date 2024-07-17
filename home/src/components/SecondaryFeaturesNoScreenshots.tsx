import clsx from "clsx";
import { FaClock } from "@react-icons/all-files/fa/FaClock";
import { FaComments } from "@react-icons/all-files/fa/FaComments";
import { FaFileUpload } from "@react-icons/all-files/fa/FaFileUpload";
import { FaUsers } from "@react-icons/all-files/fa/FaUsers";

import { Container } from "./Container";
import { Badge } from "@/components/ui/badge";

function FaBroom({
  className,
  color,
}: {
  readonly className?: string;
  readonly color?: React.SVGAttributes<SVGSVGElement>["color"];
}) {
  return (
    <svg
      fill={color}
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 576 512"
    >
      <path d="M566.6 54.6c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0l-192 192-34.7-34.7c-4.2-4.2-10-6.6-16-6.6c-12.5 0-22.6 10.1-22.6 22.6v29.1L364.3 320h29.1c12.5 0 22.6-10.1 22.6-22.6c0-6-2.4-11.8-6.6-16l-34.7-34.7 192-192zM341.1 353.4L222.6 234.9c-42.7-3.7-85.2 11.7-115.8 42.3l-8 8C76.5 307.5 64 337.7 64 369.2c0 6.8 7.1 11.2 13.2 8.2l51.1-25.5c5-2.5 9.5 4.1 5.4 7.9L7.3 473.4C2.7 477.6 0 483.6 0 489.9C0 502.1 9.9 512 22.1 512l173.3 0c38.8 0 75.9-15.4 103.4-42.8c30.6-30.6 45.9-73.1 42.3-115.8z" />
    </svg>
  );
}

function FaSoap({
  className,
  color,
}: {
  readonly className?: string;
  readonly color?: React.SVGAttributes<SVGSVGElement>["color"];
}) {
  return (
    <svg
      fill={color}
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      height="1em"
      viewBox="0 0 512 512"
    >
      <path d="M208 96a48 48 0 1 0 0-96 48 48 0 1 0 0 96zM320 256a64 64 0 1 0 0-128 64 64 0 1 0 0 128zM416 32a32 32 0 1 0 -64 0 32 32 0 1 0 64 0zm0 160c0 27.6-11.7 52.5-30.4 70.1C422.1 275.7 448 310.8 448 352c0 53-43 96-96 96H160c-53 0-96-43-96-96s43-96 96-96h88.4c-15.2-17-24.4-39.4-24.4-64H96c-53 0-96 43-96 96V416c0 53 43 96 96 96H416c53 0 96-43 96-96V288c0-53-43-96-96-96zM160 288c-35.3 0-64 28.7-64 64s28.7 64 64 64H352c35.3 0 64-28.7 64-64s-28.7-64-64-64H320 160z" />
    </svg>
  );
}

const features = [
  {
    name: "Bulk Scheduling",
    summary: "Import posts with a spreadsheet",
    description:
      "Download and fill out a template spreadsheet to schedule up to 500 posts at once.",
    icon: FaFileUpload,
  },
  {
    name: "Optimized Posting Times",
    summary: "Maximize your views automatically",
    description:
      "When creating a post, select from a list of historical best times to maximize views.",
    icon: FaClock,
  },
  {
    name: "Automatic Post Removal",
    summary: "Keep your post history clean",
    description:
      "Automatically delete posts if they don't receive enough upvotes within a selected time period.",
    icon: FaBroom,
  },
  {
    name: "First Comment Automation",
    summary: "Add context to your posts",
    description:
      "Include a comment with your post to promote more of your content.",
    icon: FaComments,
  },
  {
    name: "Unique Links",
    summary: "Upload once, share everywhere",
    description:
      "Upload your content to PostDaddy, then post it as many times as you'd like. Each post will have a unique URL that won't trigger Reddit's spam filters.",
    icon: FaSoap,
    paid: true,
  },
  {
    name: "Multi-Account",
    summary: "Manage all of your Reddit accounts",
    description:
      "Connect up to 5 Reddit accounts to PostDaddy to automate all of your accounts from a single dashboard.",
    icon: FaUsers,
    paid: true,
  },
];

function Feature({
  feature,
  isActive,
  className,
  ...props
}: {
  readonly feature: (typeof features)[0];
  readonly isActive: boolean;
  readonly className?: string;
}) {
  return (
    <div
      className={clsx(className, !isActive && "opacity-75 hover:opacity-100")}
      {...props}
    >
      <div
        className={clsx(
          "flex size-10 items-center justify-center rounded-lg",
          isActive ? "bg-blue-600" : "bg-slate-500",
        )}
      >
        <feature.icon color="white" className="size-5" />
      </div>
      <div className="inline-flex flex-row items-end gap-2.5">
        <h3
          className={clsx(
            "mt-6 text-sm font-medium",
            isActive ? "text-blue-600" : "text-slate-600",
          )}
        >
          {feature.name}
        </h3>
        {feature.paid && <Badge variant="secondary">With Subscription</Badge>}
      </div>
      <p className="mt-2 font-display text-xl text-slate-900">
        {feature.summary}
      </p>
      <p className="mt-4 text-center text-sm text-slate-600 lg:text-left">
        {feature.description}
      </p>
    </div>
  );
}

function FeaturesMobile() {
  return (
    <div className="mt-12 grid grid-cols-1 gap-x-8 gap-y-12 md:grid-cols-2 lg:hidden">
      {features.map((feature) => (
        <div key={feature.name}>
          <Feature
            className="mx-auto flex max-w-sm flex-col items-center"
            feature={feature}
            isActive
          />
        </div>
      ))}
    </div>
  );
}

function FeaturesDesktop() {
  return (
    <div className="hidden lg:mt-20 lg:block">
      <div className="grid grid-cols-3 gap-x-8 gap-y-12">
        {features.map((feature) => (
          <Feature
            key={feature.name}
            feature={{
              ...feature,
              name: feature.name,
            }}
            isActive
            className="relative"
          />
        ))}
      </div>
    </div>
  );
}

export function SecondaryFeaturesNoScreenshots() {
  return (
    <section
      className="pb-14 pt-20 sm:pb-20 sm:pt-32 lg:pb-32"
      id="secondary-features"
    >
      <Container>
        <div className="mx-auto max-w-2xl md:text-center">
          <h2 className="font-display text-3xl tracking-tight text-slate-900 sm:text-4xl">
            Designed to save your time.
          </h2>
          <p className="mt-4 text-lg tracking-tight text-slate-700">
            Scheduling content and discovering trends are a breeze with
            PostDaddy. Reduce your Reddit workflow from hours to minutes.
          </p>
        </div>
        <FeaturesMobile />
        <FeaturesDesktop />
      </Container>
    </section>
  );
}
