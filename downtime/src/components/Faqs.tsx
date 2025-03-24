import { Container } from "./Container";
import backgroundImage from "../images/background-faqs.webp";

export function Faqs() {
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
            Thank You
          </h2>
          <p className="mt-6 text-lg tracking-tight text-slate-700">
            After a great deal of difficult deliberation, we've chosen to close
            PostDaddy's doors. Over the past two years, Reddit has become much
            more hostile to users attempting to promote their brands with
            automated tools like PostDaddy with no reasonable recourse.
          </p>
          <p className="mt-6 text-lg tracking-tight text-slate-700">
            As a result, we can no longer deliver the best-in-class quality of
            service that we have strived to provide to our loyal customers. It's
            disappointing to shut down, but it is the right decision to best
            support our customers.
          </p>
          <p className="mt-4 text-lg tracking-tight text-slate-700">
            We'd like to give a heartfelt thank you to all of our users for
            their support and excellent feedback! PostDaddy was a fully
            bootstrapped service with no outside funding, so we've appreciated
            your support.
          </p>
          <p className="mt-4 text-lg tracking-tight text-slate-700">
            Thank you for using PostDaddy. It's been a pleasure providing this
            service to you all. ❤️
          </p>
          <p className="mt-4 text-lg tracking-tight text-slate-700">
            - Chase from PostDaddy
          </p>
        </div>
      </Container>
    </section>
  );
}
