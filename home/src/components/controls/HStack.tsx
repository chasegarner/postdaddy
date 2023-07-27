import { twJoin } from "tailwind-merge";

interface Props {
  children: React.ReactNode;
  spacing?: string | number;
  justify?: string;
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
