import type { FieldReport, FieldStatus } from '../../lib/fill/types';

const DOT: Record<FieldStatus, string> = { filled: 'bg-ok', check: 'bg-warn', you: 'bg-brand' };
const WORD: Record<FieldStatus, string> = { filled: 'Filled', check: 'Check this', you: 'Needs you' };

export const flaggedIndexes = (reports: FieldReport[]) => reports.filter((r) => r.status !== 'filled').map((r) => r.index);

export function FillResults({ reports }: { reports: FieldReport[] }) {
  return (
    <>
      <div className="flex gap-3 text-[11px] text-muted" aria-hidden="true">
        {(['filled', 'check', 'you'] as const).map((s) => (
          <span key={s} className="flex items-center gap-1">
            <i className={`inline-block h-2 w-2 rounded-full ${DOT[s]}`} />
            {WORD[s]}
          </span>
        ))}
      </div>
      <ul className="flex flex-col">
        {reports.map((r) => (
          <li key={r.index} data-status={r.status} className="flex items-center gap-2 border-b border-dashed border-line py-1 text-[12px] last:border-0">
            <i className={`inline-block h-2 w-2 shrink-0 rounded-full ${DOT[r.status]}`} aria-label={WORD[r.status]} />
            <span className="flex-1 truncate">{r.label || 'Unlabelled field'}</span>
            <span className="max-w-[45%] truncate text-[11.5px] text-muted">{r.value ?? WORD[r.status]}</span>
          </li>
        ))}
      </ul>
      <p className="text-[11.5px] text-muted">Check the page, finish the fields marked for you, then press the site's own submit button. summit never submits.</p>
    </>
  );
}
