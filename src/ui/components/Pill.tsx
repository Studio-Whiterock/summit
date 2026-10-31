import type { ReactNode } from 'react';

type Tone = 'ok' | 'warn' | 'clay' | 'muted';

const TONES: Record<Tone, string> = {
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  clay: 'bg-clay-soft text-clay',
  muted: 'bg-bg text-muted',
};

export function Pill({ tone = 'muted', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-block rounded-full px-2 py-px text-[11px] font-medium ${TONES[tone]}`}>{children}</span>;
}
