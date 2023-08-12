import { cn } from "@/lib/utils";

interface Props {
  readonly className?: string;
}

export function Logo(props: Props) {
  return (
    <a className="inline-block" href="/">
      <p
        className={cn(
          "font-serif text-2xl font-semibold antialiased",
          props.className,
        )}
      >
        PostDaddy
      </p>
    </a>
  );
}
