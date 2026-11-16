import type { ReactNode } from 'react';

type Tone = 'error' | 'warn' | 'ok' | 'info';

const TONES: Record<Tone, string> = {
  error: 'bg-error-soft text-ink border-error/40',
  warn: 'bg-warn-soft text-ink border-warn/40',
  ok: 'bg-ok-soft text-ink border-ok/40',
  info: 'bg-card text-muted border-line',
};

export function Banner({ tone = 'info', children, action }: { tone?: Tone; children: ReactNode; action?: ReactNode }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[12.5px] ${TONES[tone]}`}>
      <div className="flex-1">{children}</div>
      {action}
    </div>
  );
}
