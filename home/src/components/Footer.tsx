import { Container } from "./Container";
import { Logo } from "./Logo";
import { NavLink } from "./NavLink";
import { FaEnvelope } from "@react-icons/all-files/fa/FaEnvelope";
import { FaReddit } from "@react-icons/all-files/fa/FaReddit";
import { FaTwitter } from "@react-icons/all-files/fa/FaTwitter";

export function Footer() {
  const startYear = 2023;
  const currentYear = new Date().getFullYear();

  const yearDisplay =
    startYear === currentYear ? currentYear : `${startYear}-${currentYear}`;

  return (
    <footer className="bg-slate-50">
      <Container>
        <div className="py-16">
          <div className="flex items-center justify-center">
            <Logo className="margin-auto" />
          </div>
          <nav className="mt-10 text-sm" aria-label="quick links">
            <div className="-my-1 flex justify-center gap-x-6">
              <NavLink href="/#features">Features</NavLink>
              {/* <NavLink href="#testimonials">Testimonials</NavLink> */}
              <NavLink href="/#pricing">Pricing</NavLink>
              <p className="inline-block select-none rounded-lg px-2 py-1 text-sm text-slate-700">
                &bull;
              </p>
              <NavLink href="/terms-of-service">Terms of Service</NavLink>
              <NavLink href="/privacy-policy">Privacy Policy</NavLink>
            </div>
          </nav>
        </div>
        <div className="flex flex-col items-center border-t border-slate-400/10 py-10 sm:flex-row-reverse sm:justify-between">
          <div className="flex gap-x-6">
            <a
              href="https://www.reddit.com/r/PostDaddy"
              className="group"
              aria-label="r/PostDaddy on Reddit"
              target="_blank"
            >
              <FaReddit className="h-6 w-6 fill-slate-500 group-hover:fill-slate-700" />
            </a>
            <a
              href="https://twitter.com/PostDaddyApp"
              className="group"
              aria-label="PostDaddy on Twitter"
              target="_blank"
            >
              <FaTwitter className="h-6 w-6 fill-slate-500 group-hover:fill-slate-700" />
            </a>
            <a
              href="mailto:hello@postdaddy.com"
              className="group"
              aria-label="Email us"
            >
              <FaEnvelope className="h-6 w-6 fill-slate-500 group-hover:fill-slate-700" />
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
