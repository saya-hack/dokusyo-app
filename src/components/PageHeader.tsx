export function PageHeader({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-2 text-2xl font-bold tracking-wide">{title}</h1>
        {description && <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-600">{description}</p>}
      </div>
      {children}
    </div>
  );
}
