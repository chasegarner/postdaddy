import { cn } from "@/lib/utils";

interface Props {
  readonly className?: string;
}

export function Logo(props: Props) {
  const { className } = props;
  return (
    <a className="inline-block" href="/">
      <p
        className={cn(
          "font-serif text-2xl font-semibold antialiased",
          className,
        )}
      >
        PostDaddy
      </p>
    </a>
  );
}
