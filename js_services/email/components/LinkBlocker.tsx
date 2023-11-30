import * as React from "react";
import { twMerge } from "tailwind-merge";

type Props = {
  name: string;
  className?: string;
  children: React.ReactNode;
};

// This doesn't work because of the current Tailwind implementation in react-email
// Doesn't handle tailwind styles within other components
export const LinkBlocker: React.FC<Props> = (props: Props) => {
  return (
    <a
      className={twMerge(
        "pointer-events-none cursor-text text-inherit no-underline",
        props.className,
      )}
      href="#"
      {...{ name: props.name }}
    >
      {props.children}
    </a>
  );
};

export default LinkBlocker;
