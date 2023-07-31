import { Container } from "./Container";
import backgroundImage from "../images/background-faqs.jpg";

const faqs = [
  [
    {
      question: "Does PostDaddy need my Reddit username and password?",
      answer:
        "No. PostDaddy authenticates via Reddit as an application and uses the Reddit Data API to perform actions on your accounts' behalf.",
    },
    {
      question: "How does PostDaddy store my payment information?",
      answer:
        "All payment methods and information are stored securely via the Stripe payment processor. We don't have direct access to your card information.",
    },
    {
      question: "Will using PostDaddy get me shadowbanned on Reddit?",
      answer:
        "PostDaddy has some built-in protections to prevent your account from being shadowbanned. However, it is recommended that you use PostDaddy with accounts that already have posting history and some karma build up.",
    },
  ],
  [
    {
      question: "Will using PostDaddy get my account banned from Reddit?",
      answer:
        "No, using PostDaddy will not get you banned from Reddit. However, using PostDaddy spam post to Reddit will eventually get your account banned.",
    },
    {
      question: "Can I trial the paid features of PostDaddy before purchasing?",
      answer:
        "No, but almost all features of PostDaddy are available to free users.",
    },
    {
      question: "Does PostDaddy have plans for teams or agencies?",
      answer: "Not yet, but this is planned. Stay tuned for updates.",
    },
  ],
  [
    {
      question: "How do you generate reports?",
      answer:
        "You just tell us what data you need a report for, and we get our kids to create beautiful charts for you using only the finest crayons.",
    },
    {
      question: "Can we expect more inventory features?",
      answer: "In life it’s really better to never expect anything at all.",
    },
    {
      question: "I lost my password, how do I get into my account?",
      answer:
        "Send us an email and we will send you a copy of our latest password spreadsheet so you can find your information.",
    },
  ],
];

export function Faqs() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className="relative overflow-hidden bg-slate-50 py-20 sm:py-32"
    >
      <img
        className="absolute left-1/2 top-0 max-w-none -translate-y-1/4 translate-x-[-30%]"
        src={backgroundImage}
        alt=""
        width={1558}
        height={946}
        unoptimized
      />
      <Container className="relative">
        <div className="mx-auto max-w-2xl lg:mx-0">
          <h2
            id="faq-title"
            className="font-display text-3xl tracking-tight text-slate-900 sm:text-4xl"
          >
            Frequently asked questions
          </h2>
          <p className="mt-4 text-lg tracking-tight text-slate-700">
            If you can’t find what you’re looking for,{" "}
            <a href="mailto:hello@postdaddy.com">email our support team</a> and
            we'll get back to you.
          </p>
        </div>
        <ul
          role="list"
          className="mx-auto mt-16 grid max-w-2xl grid-cols-1 gap-8 lg:max-w-none lg:grid-cols-3"
        >
          {faqs.map((column, columnIndex) => (
            <li key={columnIndex}>
              <ul role="list" className="flex flex-col gap-y-8">
                {column.map((faq, faqIndex) => (
                  <li key={faqIndex}>
                    <h3 className="font-display text-lg leading-7 text-slate-900">
                      {faq.question}
                    </h3>
                    <p className="mt-4 text-sm text-slate-700">{faq.answer}</p>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
