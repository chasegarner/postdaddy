import { Button } from "./Button";
import { Container } from "./Container";
import backgroundImage from "../images/background-call-to-action.jpg";
import { Paths } from "@/lib/paths";

export function CallToAction() {
  return (
    <section
      id="get-started-today"
      className="relative overflow-hidden bg-blue-600 py-32"
    >
      <img
        className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2"
        src={backgroundImage}
        alt=""
        width={2347}
        height={1244}
        unoptimized
      />
      <Container className="relative">
        <div className="mx-auto max-w-xl text-center">
          <h2 className="font-display text-3xl tracking-tight text-white sm:text-4xl">
            Expand your reach on Reddit today
          </h2>
          <p className="mt-4 text-lg tracking-tight text-white">
            Try all of PostDaddy's powerful features, and post up to 10 times
            per month for free. Upgrade whenever you're ready.
          </p>
          <Button href={Paths.SignUp} color="white" className="mt-10">
            Use for free
          </Button>
        </div>
      </Container>
    </section>
  );
}
