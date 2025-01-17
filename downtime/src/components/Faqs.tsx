import { Container } from "./Container";
import backgroundImage from "../images/background-faqs.webp";
import { Button } from "./Button";
import { Input } from "./ui/input";
import React from "react";
import { getApiEndpoint, runMainApiRequest } from "@/scripts/api";

type RecordSuccessResponse = {
  status: "success";
  recorded: string;
};

export function Faqs() {
  const [email, setEmail] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  return (
    <section
      aria-labelledby="faq-title"
      className="relative h-full flex-1 overflow-hidden bg-slate-50 py-20 sm:py-32"
      id="faqs"
    >
      <img
        alt=""
        className="absolute left-1/2 top-0 max-w-none -translate-y-1/4 translate-x-[-30%]"
        height={946}
        src={backgroundImage.src}
        width={1558}
      />
      <Container className="relative">
        <div className="mx-auto max-w-4xl lg:mx-0">
          <h2
            className="pb-4 font-display text-3xl tracking-tight text-slate-900 sm:text-4xl"
            id="faq-title"
          >
            PostDaddy will return
          </h2>
          <p className="mt-4 text-lg tracking-tight text-slate-700">
            We'd like to give a heartfelt thank you to all of our early users
            for their support and excellent feedback! PostDaddy is a fully
            bootstrapped service with no outside funding, so we appreciate your
            support. ❤️
          </p>
          <p className="mt-6 text-lg tracking-tight text-slate-700">
            Over the past two years, Reddit has become less of a viable platform
            for promotion, and we've decided we need to change our strategy to
            ensure that we can support and protect our users (and their
            accounts) to the best of our ability.
          </p>
          <p className="mt-6 text-lg tracking-tight text-slate-700">
            In addition, we intend to expand the amount of platforms we support.
            There are plenty of social media services that are more receptive to
            brand promotion than Reddit!
          </p>
          <p className="mt-6 text-lg tracking-tight text-slate-700">
            Our ultimate goal is to create the best, most fair priced social
            media scheduling platform out there with all of the tools you need
            to be productive and none of the unnecessary bells and whistles. To
            do so, we need to take some time to pivot and make widescale
            technical changes to support our vision.
          </p>
          <p className="mt-6 text-lg tracking-tight text-slate-700">
            Currently, we do not have a fixed timeline for relaunch, but we're
            working hard to get things up and running as quickly as possible.
          </p>
          <p className="mt-6 text-lg tracking-tight text-slate-700">
            Thank you for your patience during this transition.
          </p>
          {/* <p className="mt-6 text-lg tracking-tight text-slate-700">
            Thank you for your patience during this transition. If you would
            like to stay updated on the PostDaddy relaunch, please enter your
            email here:
          </p>
          <form className="mt-8 max-w-xl">
            <div className="flex gap-x-4">
              <label htmlFor="email-address" className="sr-only">
                Email address
              </label>
              <Input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                id="email-address"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="Enter your email"
                disabled={loading}
              ></Input>
              <Button
                onClick={async () => {
                  setLoading(true);
                  const [success, response] =
                    await runMainApiRequest<RecordSuccessResponse>(
                      fetch(getApiEndpoint("record"), {method: "POST", body: JSON.stringify({"email": email})}),
                    );
                  if (success) {
                    alert(response.recorded);
                  } else {
                    alert("Failed");
                  }
                  setLoading(false);
                }}
                color="blue"
                children="Get Notified"
              ></Button>
            </div>
            <p className="mt-4 text-sm text-slate-500">
              Your email address will only be used to send a one-time PostDaddy
              relaunch announcement. It will not be added to a marketing list or
              shared with third parties.
            </p>
          </form> */}
        </div>
      </Container>
    </section>
  );
}
