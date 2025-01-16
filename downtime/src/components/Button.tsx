import { cva } from "class-variance-authority";
import { twMerge } from "tailwind-merge";

const buttonStyles = cva(
  "group inline-flex items-center justify-center rounded-full px-4 py-2 text-sm",
  {
    variants: {
      variant: {
        solid:
          "font-semibold focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2",
        outline: "ring-1 focus:outline-none",
      },
      color: {
        slate: "",
        blue: "",
        white: "",
      },
    },
    compoundVariants: [
      {
        variant: "solid",
        color: "slate",
        className:
          "bg-slate-900 text-white hover:bg-slate-700 hover:text-slate-100 focus-visible:outline-slate-900 active:bg-slate-800 active:text-slate-300",
      },
      {
        variant: "solid",
        color: "blue",
        className:
          "bg-blue-600 text-white hover:bg-blue-500 hover:text-slate-100 focus-visible:outline-blue-600 active:bg-blue-800 active:text-blue-100",
      },
      {
        variant: "solid",
        color: "white",
        className:
          "bg-white text-slate-900 hover:bg-blue-50 focus-visible:outline-white active:bg-blue-200 active:text-slate-600",
      },
      {
        variant: "outline",
        color: "slate",
        className:
          "text-slate-700 ring-slate-200 hover:text-slate-900 hover:ring-slate-300 focus-visible:outline-blue-600 focus-visible:ring-slate-300 active:bg-slate-100 active:text-slate-600",
      },
      {
        variant: "outline",
        color: "white",
        className:
          "text-white ring-slate-700 hover:ring-slate-500 focus-visible:outline-white active:text-slate-400 active:ring-slate-700",
      },
    ],
    defaultVariants: {
      color: "slate",
      variant: "solid",
    },
  },
);
export function Button({
  variant = "solid",
  color = "slate",
  className,
  href,
  onClick,
  children,
}: {
  readonly variant?: "solid" | "outline";
  readonly color?: "slate" | "blue" | "white";
  readonly className?: string;
  readonly href?: string;
  readonly children: React.ReactNode;
  readonly onClick?: () => void;
}) {
  const fullClassName = twMerge(
    buttonStyles({
      variant,
      color,
    }),
    className,
  );

  return href ? (
    <a className={fullClassName} href={href}>
      {children}
    </a>
  ) : (
    <button type="button" className={fullClassName} onClick={onClick}>
      {children}
    </button>
  );
}
