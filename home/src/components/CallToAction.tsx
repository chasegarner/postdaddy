import { Button } from "./Button";
import { Container } from "./Container";
import backgroundImage from "../images/background-call-to-action.webp";
import { Paths } from "@/lib/paths";

export function CallToAction() {
  return (
    <section
      className="relative overflow-hidden bg-blue-600 py-32"
      id="get-started-today"
    >
      <img
        alt=""
        className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2"
        height={1244}
        src={backgroundImage.src}
        width={2347}
      />
      <Container className="relative">
        <div className="mx-auto max-w-xl text-center">
          <h2 className="font-display text-3xl tracking-tight text-white sm:text-4xl">
            Expand your reach on Reddit today
          </h2>
          <p className="mt-4 text-lg tracking-tight text-white">
            Try all of PostDaddy&apos;s powerful features, and post up to 5
            times per month for free. Upgrade whenever you&apos;re ready.
          </p>
          <Button className="mt-10" color="white" href={Paths.SignUp}>
            Use for free
          </Button>
        </div>
      </Container>
    </section>
  );
}
