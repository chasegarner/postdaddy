interface CenterProps {
  readonly children: React.ReactNode;
}

export function Center(props: CenterProps) {
  const { children } = props;
  return <div className="flex items-center justify-center">{children}</div>;
}
