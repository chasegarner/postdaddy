import React from "react";
import * as Popover from "@radix-ui/react-popover";
import clsx from "clsx";

import { Button } from "./Button";
import { Container } from "./Container";
import { NavLink } from "./NavLink";
import { Paths } from "@/lib/paths";
import { Logo } from "./Logo";
import { cn, getCookie } from "@/lib/utils";
import { redirectToMainApp } from "@/scripts/redirect";
import { NoScriptWarning } from "./NoScriptWarning";

function MobileNavLink({
  href,
  close,
  children,
}: {
  readonly href: string;
  readonly close: () => void;
  readonly children: React.ReactNode;
}) {
  return (
    <a onClick={close} className="block w-full p-2" href={href}>
      {children}
    </a>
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
  const [open, setOpen] = React.useState(false);
  const close = () => setOpen(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          aria-label="Toggle Navigation"
          className="ui-not-focus-visible:outline-none relative z-10 flex size-8 items-center justify-center"
        >
          <MobileNavIcon open={open} />
        </button>
      </Popover.Trigger>
      {/* <Popover.Overlay className="fixed inset-0 bg-slate-300/50" /> */}
      {open && <div className="fixed inset-0 bg-slate-300/50" />}
      <Popover.Portal>
        <Popover.Content className="inset-x-0 top-full z-[20000] flex w-[100vw] origin-top items-center justify-center data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2">
          <div className="top-full z-[20000] mx-4 mt-11 w-full flex-col rounded-2xl bg-white p-4 text-lg tracking-tight text-slate-900 shadow-xl ring-1 ring-slate-900/5">
            <MobileNavLink close={close} href="/#features">
              Features
            </MobileNavLink>
            <MobileNavLink close={close} href="/#pricing">
              Pricing
            </MobileNavLink>
            <MobileNavLink close={close} href="/#faqs">
              FAQs
            </MobileNavLink>
            {!loggedIn && (
              <>
                <hr className="m-2 border-slate-300/40" />
                <MobileNavLink close={close} href={Paths.LogIn}>
                  Sign in
                </MobileNavLink>
              </>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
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
