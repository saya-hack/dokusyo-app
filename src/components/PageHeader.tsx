export function PageHeader({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="text-2xl leading-snug font-bold tracking-wide">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-600">{description}</p>}
      </div>
      {children}
    </div>
  );
}
