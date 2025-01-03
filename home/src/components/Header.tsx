import React from "react";
import { Popover, Transition } from "@headlessui/react";
import clsx from "clsx";

import { Button } from "./Button";
import { Container } from "./Container";
import { NavLink } from "./NavLink";
import { Paths } from "@/lib/paths";
import { Logo } from "./Logo";
import { cn, getCookie } from "@/lib/utils";
import { redirectToMainApp } from "@/scripts/redirect";
import { NoScriptWarning } from "./NoScriptWarning";
import { ShutdownNotice } from "@/components/ShutdownNotice";

function MobileNavLink({
  href,
  children,
}: {
  readonly href: string;
  readonly children: React.ReactNode;
}) {
  return (
    <Popover.Button as="a" className="block w-full p-2" href={href}>
      {children}
    </Popover.Button>
  );
}

function MobileNavIcon({ open }: { readonly open?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className="size-3.5 overflow-visible stroke-slate-700"
      fill="none"
      strokeLinecap="round"
      strokeWidth={2}
    >
      <path
        className={clsx(
          "origin-center transition",
          open && "scale-90 opacity-0",
        )}
        d="M0 1H14M0 7H14M0 13H14"
      />
      <path
        className={clsx(
          "origin-center transition",
          !open && "scale-90 opacity-0",
        )}
        d="M2 2L12 12M12 2L2 12"
      />
    </svg>
  );
}

interface MobileNavigationProps {
  readonly loggedIn: boolean;
}

function MobileNavigation(props: MobileNavigationProps) {
  const { loggedIn } = props;
  return (
    <Popover>
      <Popover.Button
        aria-label="Toggle Navigation"
        className="relative z-10 flex size-8 items-center justify-center ui-not-focus-visible:outline-none"
      >
        {({ open }) => <MobileNavIcon open={open} />}
      </Popover.Button>
      <Transition.Root>
        <Transition.Child
          as={React.Fragment}
          enter="duration-150 ease-out"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="duration-150 ease-in"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <Popover.Overlay className="fixed inset-0 bg-slate-300/50" />
        </Transition.Child>
        <Transition.Child
          as={React.Fragment}
          enter="duration-150 ease-out"
          enterFrom="opacity-0 scale-95"
          enterTo="opacity-100 scale-100"
          leave="duration-100 ease-in"
          leaveFrom="opacity-100 scale-100"
          leaveTo="opacity-0 scale-95"
        >
          <Popover.Panel
            as="div"
            className="absolute inset-x-0 top-full mt-4 flex origin-top flex-col rounded-2xl bg-white p-4 text-lg tracking-tight text-slate-900 shadow-xl ring-1 ring-slate-900/5"
          >
            <MobileNavLink href="/#features">Features</MobileNavLink>
            <MobileNavLink href="/#pricing">Pricing</MobileNavLink>
            <MobileNavLink href="/#faqs">FAQs</MobileNavLink>
            {!loggedIn && (
              <>
                <hr className="m-2 border-slate-300/40" />
                <MobileNavLink href={Paths.LogIn}>Sign in</MobileNavLink>
              </>
            )}
          </Popover.Panel>
        </Transition.Child>
      </Transition.Root>
    </Popover>
  );
}

export function Header() {
  const [isInInitialPosition, setIsInInitialPosition] = React.useState(false);
  const [isLoggedIn, setIsLoggedIn] = React.useState(false);

  const handleScroll = () => {
    const offset = window.scrollY;
    setIsInInitialPosition(offset < 5);
  };

  React.useEffect(() => {
    setIsLoggedIn(getCookie("logged-in") === "true");
    handleScroll();
    window.addEventListener("scroll", handleScroll);
    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-20 bg-white",
        isInInitialPosition ? "" : "drop-shadow-md",
      )}
    >
      <ShutdownNotice />
      <NoScriptWarning />
      <Container>
        <nav className="relative z-50 flex justify-between py-6">
          <div className="flex items-center md:gap-x-12">
            <Logo />
            <div className="hidden md:flex md:gap-x-6">
              <NavLink href="/#features">Features</NavLink>
              {/* <NavLink href="#testimonials">Testimonials</NavLink> */}
              <NavLink href="/#pricing">Pricing</NavLink>
              <NavLink href="/#faqs">FAQs</NavLink>
            </div>
          </div>
          <div className="flex items-center gap-x-5 md:gap-x-8">
            {!isLoggedIn && (
              <>
                <div className="hidden md:block">
                  <NavLink href={Paths.LogIn}>Sign in</NavLink>
                </div>
                <Button color="blue" href={Paths.SignUp}>
                  <span>Sign up for free</span>
                </Button>
              </>
            )}
            {isLoggedIn && (
              <Button color="blue" onClick={() => redirectToMainApp(false)}>
                <span>Launch PostDaddy</span>
              </Button>
            )}
            <div className="-mr-1 md:hidden">
              <MobileNavigation loggedIn={isLoggedIn} />
            </div>
          </div>
        </nav>
      </Container>
    </header>
  );
}
