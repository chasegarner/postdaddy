export function NavLink({
  href,
  children,
}: {
  readonly href?: string;
  readonly children: React.ReactNode;
}) {
  return (
    <a
      className="inline-block rounded-lg px-2 py-1 text-sm text-slate-700 hover:bg-slate-100 hover:text-slate-900"
      href={href}
    >
      {children}
    </a>
  );
}
