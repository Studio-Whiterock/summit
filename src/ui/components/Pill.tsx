import type { ReactNode } from 'react';

type Tone = 'ok' | 'warn' | 'error' | 'muted';

/* Whiterock StatusPill: a subtle fill, the status colour in a 6px dot, the label in ink. */
const FILL: Record<Tone, string> = {
  ok: 'bg-ok-soft text-ink',
  warn: 'bg-warn-soft text-ink',
  error: 'bg-error-soft text-ink',
  muted: 'bg-overlay text-muted',
};
const DOT: Record<Tone, string | null> = { ok: 'bg-ok', warn: 'bg-warn', error: 'bg-error', muted: null };

export function Pill({ tone = 'muted', children }: { tone?: Tone; children: ReactNode }) {
  const dot = DOT[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-px text-[11px] font-medium ${FILL[tone]}`}>
      {dot && <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${dot}`} />}
      {children}
    </span>
  );
}
