import React from "react";

import { Container } from "./Container";
import { Logo } from "./Logo";
import { cn } from "@/lib/utils";

export function Header() {
  const [isInInitialPosition, setIsInInitialPosition] = React.useState(false);

  const handleScroll = () => {
    const offset = window.scrollY;
    setIsInInitialPosition(offset < 5);
  };

  React.useEffect(() => {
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
      <Container>
        <nav className="relative z-50 flex justify-between py-6">
          <div className="flex items-center md:gap-x-12">
            <Logo />
          </div>
        </nav>
      </Container>
    </header>
  );
}
