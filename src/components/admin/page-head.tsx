/** Admin page title row: title left, optional actions right, on one ink hairline. */
export function PageHead({ title, lead, actions }: { title: string; lead?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[1.75rem] leading-tight font-medium tracking-[-0.025em] md:text-[2rem]">{title}</h1>
        {lead && <p className="mt-1.5 max-w-[60ch] text-[0.9375rem] text-ink-2">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
