import { twJoin } from "tailwind-merge";

interface Props {
  readonly children: React.ReactNode;
  // readonly spacing?: string | number;
  readonly justify?: string;
}

// TODO: Complete
export function HStack(props: Props) {
  const { children, justify } = props;
  return (
    <div
      className={twJoin(
        "flex flex-row",
        justify === "space-between" ? "justify-between" : "",
      )}
    >
      {children}
    </div>
  );
}
