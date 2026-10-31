import type { ReactNode } from 'react';
import { Panel } from '../Panel';

export const STEPS = ['license', 'provider', 'profile', 'resume', 'sync'] as const;

export function StepFrame({ step, title, intro, children, footer }: { step: (typeof STEPS)[number]; title: string; intro?: ReactNode; children: ReactNode; footer: ReactNode }) {
  return (
    <Panel header={<span className="text-[11.5px] text-muted">Setup, step {STEPS.indexOf(step) + 1} of {STEPS.length}</span>} footer={footer}>
      <div className="flex flex-col gap-1">
        <h1 className="font-serif text-[22px] leading-tight font-semibold">{title}</h1>
        {intro && <p className="text-[13px] text-muted">{intro}</p>}
      </div>
      {children}
    </Panel>
  );
}
