import { Container } from "./Container";
import { FaEnvelope } from "@react-icons/all-files/fa/FaEnvelope";

export function Footer() {
  const startYear = 2023;
  const currentYear = new Date().getFullYear();

  const yearDisplay =
    startYear === currentYear ? currentYear : `${startYear}-${currentYear}`;

  return (
    <footer className="bg-slate-50">
      <Container>
        <div className="flex flex-col items-center border-t border-slate-400/10 py-10 sm:flex-row-reverse sm:justify-between">
          <div className="flex gap-x-6">
            <a
              aria-label="Email us"
              className="group"
              href="mailto:hello@postdaddy.com"
            >
              <FaEnvelope className="size-6 fill-slate-500 group-hover:fill-slate-700" />
            </a>
          </div>
          <p className="mt-6 text-sm text-slate-500 sm:mt-0">
            Copyright &copy; {yearDisplay} RTools LLC. All rights reserved.
          </p>
        </div>
      </Container>
    </footer>
  );
}
