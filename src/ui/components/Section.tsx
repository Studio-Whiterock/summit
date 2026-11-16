import type { ReactNode } from 'react';

export type SectionState = 'done' | 'active' | 'waiting';

/** One part of the job page. Done and waiting sections shrink to a single line; only the active one is a full card. */
export function Section({ n, title, state, summary, children }: { n: number; title: string; state: SectionState; summary?: ReactNode; children?: ReactNode }) {
  const dot = state === 'done' ? 'bg-ok text-on-fill' : state === 'active' ? 'bg-brand text-brand-on' : 'bg-line text-muted';
  return (
    <section aria-label={title} className={state === 'active' ? 'rounded-xl border border-line bg-card p-3' : 'px-1 py-1.5'}>
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className={`grid h-[18px] w-[18px] place-items-center rounded-full text-[10.5px] font-semibold ${dot}`}>
          {state === 'done' ? '✓' : n}
        </span>
        <h2 className={`flex-1 text-[13px] font-semibold ${state === 'waiting' ? 'text-muted' : 'text-ink'}`}>{title}</h2>
        {summary && <span className="text-[11.5px] text-muted">{summary}</span>}
      </div>
      {state === 'active' && children && <div className="mt-2.5 flex flex-col gap-2.5">{children}</div>}
    </section>
  );
}
