import { Container } from "./Container";
import backgroundImage from "../images/background-faqs.webp";

const faqs = [
  [
    {
      question:
        "Will I get banned or suspended from Reddit for using PostDaddy?",
      answer:
        "PostDaddy has built-in protections to ensure that your account doesn't violate any of the Reddit API terms of service. However, you may be banned or suspended if you use PostDaddy to submit content disallowed by the Reddit terms of service.",
    },
    {
      question: "Will I get shadowbanned from Reddit for using PostDaddy?",
      answer: [
        "Using PostDaddy will not get your account shadowbanned. Posting spam or posting excessively may result in a shadowban.",
        "To reduce your chances of a shadow ban, only use Reddit accounts with post or comment history. Established accounts are less likely to be flagged for spam.",
        "In the unlikely event that your account gets shadowbanned, you can easily appeal the decision on Reddit.",
      ],
    },
    {
      question: "Is PostDaddy affected by the recent Reddit API changes?",
      answer:
        "PostDaddy is fully compliant with the new terms of the Reddit API. We're not going anywhere!",
    },
  ],
  [
    {
      question: "Do I need to give PostDaddy my Reddit username and password?",
      answer:
        "No. When you connect an account, Reddit will prompt you to authorize PostDaddy to act on your behalf. You can revoke this permission at any time on the Connected Accounts page or through application settings on Reddit.",
    },
    {
      question: "Is PostDaddy optimized for mobile devices?",
      answer:
        "PostDaddy is fully optimized for mobile devices, desktops, and tablets. Use any device that you'd like.",
    },
    {
      question: "Can I upload NSFW content to Reddit with PostDaddy?",
      answer:
        "Yes, this use case is supported. You can upload images, GIFs, and videos.",
    },
  ],
  [
    {
      question: "Is there a free trial available for PostDaddy?",
      answer:
        "Most features are available on the free plan. Feel free to try all the features and post up to 10 times per month before upgrading.",
    },
    {
      question:
        "Does PostDaddy have subscription plans for larger businesses and agencies?",
      answer:
        "We intend to launch plans and features for businesses by the end of 2023. Stay tuned!",
    },
    {
      question: "How does PostDaddy store my payment information?",
      answer:
        "PostDaddy uses Stripe, one of the world's most trusted payment processors, for billing. We have no direct access to your payment information.",
    },
  ],
];

export function Faqs() {
  return (
    <section
      aria-labelledby="faq-title"
      className="relative overflow-hidden bg-slate-50 py-20 sm:py-32"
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
        <div className="mx-auto max-w-2xl lg:mx-0">
          <h2
            className="font-display text-3xl tracking-tight text-slate-900 sm:text-4xl"
            id="faq-title"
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
          className="mx-auto mt-16 grid max-w-2xl grid-cols-1 gap-8 lg:max-w-none lg:grid-cols-3"
          role="list"
        >
          {faqs.map((column, columnIndex) => (
            <li key={columnIndex}>
              <ul className="flex flex-col gap-y-8" role="list">
                {column.map((faq, faqIndex) => (
                  <li key={faqIndex}>
                    <h3 className="font-display text-lg leading-7 text-slate-900">
                      {faq.question}
                    </h3>
                    <FaqAnswer answer={faq.answer} />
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

function FaqAnswer({ answer }: { answer: string | string[] }) {
  const normalizedAnswer = typeof answer === "string" ? [answer] : answer;
  return normalizedAnswer.map((answerItem) => (
    <p className="mt-4 text-sm text-slate-700">{answerItem}</p>
  ));
}
