import { cn } from "@/lib/utils";

interface Props {
  readonly children: React.ReactNode;
  readonly spacing?: number;
  readonly className?: string;
}

const numbersToColumnGaps: Record<number, string> = {
  0: "gap-0",
  0.5: "gap-0.5",
  1: "gap-1",
  2: "gap-2",
  2.5: "gap-2.5",
  3: "gap-3",
  3.5: "gap-3.5",
  4: "gap-4",
  5: "gap-5",
  6: "gap-6",
  7: "gap-7",
  8: "gap-8",
};

export function Stack(props: Props) {
  const { children, spacing, className } = props;
  return (
    <div
      className={cn(
        "flex flex-col",
        className,
        spacing ? numbersToColumnGaps[spacing] : "",
      )}
    >
      {children}
    </div>
  );
}
