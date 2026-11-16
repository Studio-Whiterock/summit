import type { Evidence, Posting, Tier } from '../../lib/types';
import { Pill } from '../components/Pill';

const TIER_NAMES: Record<Tier, string> = { P1: 'Must-have', P2: 'Strongly desired', P3: 'Nice to have' };
const STATUS_TONE = { strong: 'ok', partial: 'warn', gap: 'error' } as const;
const STATUS_WORD = { strong: 'Strong', partial: 'Partial', gap: 'Gap' } as const;

export function coverageCount(evidence: Evidence[]): { covered: number; total: number } {
  return { covered: evidence.filter((e) => e.status !== 'gap').length, total: evidence.length };
}

/** "9 of 12" in the serif is the one big number on the page; the rest stays small. */
export function Coverage({ posting, evidence }: { posting: Posting; evidence: Evidence[] }) {
  const { covered, total } = coverageCount(evidence);
  const byId = new Map(evidence.map((e) => [e.requirementId, e]));
  return (
    <section aria-label="Coverage" className="flex flex-col gap-2 px-1">
      <div className="flex items-baseline gap-2">
        <span className="font-mono text-[26px] leading-none font-medium tabular-nums">
          {covered}
          <span className="text-muted"> / {total}</span>
        </span>
        <span className="text-[12px] text-muted">{`${covered} of ${total} requirements`}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded bg-line" aria-hidden="true">
        <div className="h-full bg-ok" style={{ width: `${total ? (covered / total) * 100 : 0}%` }} />
      </div>
      <details className="text-[12.5px]">
        <summary className="cursor-pointer text-muted">Show requirements and evidence</summary>
        <div className="mt-2 flex flex-col gap-2">
          {(['P1', 'P2', 'P3'] as const).map((tier) => {
            const reqs = posting.requirements.filter((r) => r.tier === tier);
            if (!reqs.length) return null;
            return (
              <div key={tier}>
                <h3 className="text-[12px] font-semibold">{TIER_NAMES[tier]}</h3>
                <ul className="mt-1 flex flex-col gap-1">
                  {reqs.map((r) => {
                    const e = byId.get(r.id);
                    const status = e?.status ?? 'gap';
                    return (
                      <li key={r.id} className="flex flex-col">
                        <span className="flex items-center gap-2">
                          <Pill tone={STATUS_TONE[status]}>{STATUS_WORD[status]}</Pill>
                          {r.text}
                        </span>
                        {e?.evidence && <span className="pl-1 text-[11.5px] text-muted">{e.evidence}</span>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </details>
    </section>
  );
}
