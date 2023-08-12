import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { type VariantProps, cva } from "class-variance-authority";

import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

const buttonVariants = cva(
  "inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline:
          "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        sm: "rounded-md",
        md: "",
        lg: "rounded-md",
        icon: "h-10 w-10",
      },
    },
    compoundVariants: [
      {
        variant: ["default", "destructive", "ghost", "outline", "secondary"],
        size: "sm",
        className: "h-9 px-3",
      },
      {
        variant: ["default", "destructive", "ghost", "outline", "secondary"],
        size: "md",
        className: "h-10 px-4 py-2",
      },
      {
        variant: ["default", "destructive", "ghost", "outline", "secondary"],
        size: "lg",
        className: "h-11 px-8",
      },
    ],
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  readonly asChild?: boolean;
  readonly isLoading?: boolean;
  readonly loadingText?: string;
  readonly leftIcon?: React.ReactElement;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      className,
      variant,
      size,
      isLoading,
      loadingText,
      disabled,
      leftIcon,
      asChild = false,
      ...props
    },
    ref,
  ) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        disabled={disabled || isLoading}
        ref={ref}
        {...props}
      >
        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {isLoading && loadingText}
        {!isLoading &&
          leftIcon &&
          React.cloneElement(leftIcon, {
            className: cn("mr-2 h-4 w-4", leftIcon.props.className),
          })}
        {!isLoading && children}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
