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
            <Logo />
          </div>
          <nav aria-label="quick links" className="mt-10 text-sm">
            <div className="-my-1 flex flex-col items-center justify-center gap-x-6 gap-y-4 md:flex-row md:gap-y-0">
              <div className="flex flex-row gap-x-6">
                <NavLink href="/#features">Features</NavLink>
                {/* <NavLink href="#testimonials">Testimonials</NavLink> */}
                <NavLink href="/#pricing">Pricing</NavLink>
                <NavLink href="/#faqs">FAQs</NavLink>
              </div>
              <p className="inline-block hidden select-none rounded-lg px-2 py-1 text-sm text-slate-700 md:inline">
                &bull;
              </p>
              <div className="flex flex-row gap-x-6">
                <NavLink href="/terms-of-service">Terms of Service</NavLink>
                <NavLink href="/privacy-policy">Privacy Policy</NavLink>
              </div>
            </div>
          </nav>
        </div>
        <div className="flex flex-col items-center border-t border-slate-400/10 py-10 sm:flex-row-reverse sm:justify-between">
          <div className="flex gap-x-6">
            <a
              aria-label="r/PostDaddy on Reddit"
              className="group"
              href="https://www.reddit.com/r/PostDaddy"
              rel="noreferrer"
              target="_blank"
            >
              <FaReddit className="h-6 w-6 fill-slate-500 group-hover:fill-slate-700" />
            </a>
            {/* <a
              aria-label="PostDaddy on Twitter"
              className="group"
              href="https://twitter.com/PostDaddyApp"
              rel="noreferrer"
              target="_blank"
            >
              <FaTwitter className="h-6 w-6 fill-slate-500 group-hover:fill-slate-700" />
            </a> */}
            <a
              aria-label="Email us"
              className="group"
              href="mailto:hello@postdaddy.com"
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
