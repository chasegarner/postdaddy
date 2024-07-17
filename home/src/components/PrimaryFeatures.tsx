import { useEffect, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import clsx from "clsx";

import { Container } from "./Container";
import backgroundImage from "../images/background-features.webp";
import screenshotAnalytics from "../images/screenshots/analytics.webp";
import screenshotCreatePost from "../images/screenshots/create-post.webp";
import screenshotInspiration from "../images/screenshots/inspiration.webp";
import screenshotMyContent from "../images/screenshots/my-content.webp";

const features = [
  {
    id: "schedule-posts" as const,
    title: "Schedule posts",
    description:
      "Schedule your posts ahead of time to save hours fumbling around on Reddit. Set submission dates on your posts, and PostDaddy will submit them when it's time.",
    image: screenshotCreatePost,
  },
  {
    id: "manage-content" as const,
    title: "Manage your content",
    description:
      "Upload images and videos to PostDaddy to quickly post them to multiple subreddits. Organize files with tags, and easily track where you've posted them before.",
    image: screenshotMyContent,
  },
  {
    id: "analytics" as const,
    title: "Track your progress",
    description:
      "Review your post engagement over time to help you evolve your content strategy.",
    image: screenshotAnalytics,
  },
  {
    id: "get-inspired" as const,
    title: "Get inspired",
    description:
      "Quickly look up the most popular post times, keywords, titles, and more. See all of the latest trending content at a glance in an Instagram-style grid.",
    image: screenshotInspiration,
  },
];
type FeatureId = (typeof features)[number]["id"];

export function PrimaryFeatures() {
  const [tabOrientation, setTabOrientation] = useState<
    "horizontal" | "vertical"
  >("horizontal");
  const [selectedIndex, setSelectedIndex] =
    useState<FeatureId>("schedule-posts");

  useEffect(() => {
    const lgMediaQuery = window.matchMedia("(min-width: 1024px)");

    function onMediaQueryChange({ matches }: { matches?: boolean }) {
      setTabOrientation(matches ? "vertical" : "horizontal");
    }

    onMediaQueryChange(lgMediaQuery);
    lgMediaQuery.addEventListener("change", onMediaQueryChange);

    return () => {
      lgMediaQuery.removeEventListener("change", onMediaQueryChange);
    };
  }, []);

  return (
    <section
      aria-label="Features for running your books"
      className="relative overflow-hidden bg-blue-600 pb-28 pt-20 sm:py-32"
      id="features"
    >
      <img
        alt=""
        className="absolute left-1/2 top-1/2 max-w-none translate-x-[-44%] translate-y-[-42%]"
        height={1636}
        src={backgroundImage.src}
        width={2245}
      />
      <Container className="relative">
        <div className="max-w-2xl md:mx-auto md:text-center xl:max-w-none">
          <h2 className="font-display text-3xl tracking-tight text-white sm:text-4xl md:text-5xl">
            Come for post scheduling, stay for everything else.
          </h2>
          <p className="mt-6 text-lg tracking-tight text-blue-100">
            PostDaddy is packed with features that optimize your Reddit
            workflow.
          </p>
        </div>
        <Tabs.Root
          className="mt-16 grid grid-cols-1 items-center gap-y-2 pt-10 sm:gap-y-6 md:mt-20 lg:grid-cols-12 lg:pt-0"
          orientation={tabOrientation}
          value={selectedIndex}
          onValueChange={(value) => setSelectedIndex(value as FeatureId)}
        >
          <div className="-mx-4 flex overflow-x-auto pb-4 sm:mx-0 sm:overflow-visible sm:pb-0 lg:col-span-5">
            <Tabs.List className="relative z-10 flex gap-x-4 whitespace-nowrap px-4 sm:mx-auto sm:px-0 lg:mx-0 lg:block lg:gap-x-0 lg:gap-y-1 lg:whitespace-normal">
              {features.map((feature) => (
                <div
                  role="tab"
                  key={feature.title}
                  className={clsx(
                    "group relative rounded-full px-4 py-1 lg:rounded-l-xl lg:rounded-r-none lg:p-6",
                    selectedIndex === feature.id
                      ? "bg-white lg:bg-white/10 lg:ring-1 lg:ring-inset lg:ring-white/10"
                      : "hover:bg-white/10 lg:hover:bg-white/5",
                  )}
                >
                  <h3>
                    <Tabs.Trigger
                      value={feature.id}
                      className={clsx(
                        "ui-not-focus-visible:outline-none font-display text-lg",
                        selectedIndex === feature.id
                          ? "text-blue-600 lg:text-white"
                          : "text-blue-100 hover:text-white lg:text-white",
                      )}
                    >
                      <span className="absolute inset-0 rounded-full lg:rounded-l-xl lg:rounded-r-none" />
                      {feature.title}
                    </Tabs.Trigger>
                  </h3>
                  <p
                    className={clsx(
                      "mt-2 hidden text-sm lg:block",
                      selectedIndex === feature.id
                        ? "text-white"
                        : "text-blue-100 group-hover:text-white",
                    )}
                  >
                    {feature.description}
                  </p>
                </div>
              ))}
            </Tabs.List>
          </div>
          <div className="lg:col-span-7">
            {features.map((feature) => (
              <Tabs.Content
                className="data-[state=inactive]:hidden"
                forceMount
                key={feature.title}
                value={feature.id}
              >
                <div className="relative sm:px-6 lg:hidden">
                  <div className="absolute -inset-x-4 bottom-[-4.25rem] top-[-6.5rem] bg-white/10 ring-1 ring-inset ring-white/10 sm:inset-x-0 sm:rounded-t-xl" />
                  <p className="relative mx-auto max-w-2xl text-base text-white sm:text-center">
                    {feature.description}
                  </p>
                </div>
                <div className="mt-10 w-[45rem] overflow-hidden rounded-xl bg-slate-50 shadow-xl shadow-blue-900/20 sm:w-auto lg:mt-0 lg:w-[67.8125rem]">
                  <img
                    className="w-full"
                    src={feature.image.src}
                    alt=""
                    sizes="(min-width: 1024px) 67.8125rem, (min-width: 640px) 100vw, 45rem"
                  />
                </div>
              </Tabs.Content>
            ))}
          </div>
        </Tabs.Root>
      </Container>
    </section>
  );
}
