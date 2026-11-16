import { useMemo, useState } from 'react';
import { lineDiff } from '../../lib/resume/diff';
import type { JobReview, Variant } from '../../lib/types';
import { Banner } from '../components/Banner';
import { Button } from '../components/Button';
import { usePdfUrl } from '../hooks';

export function ResumeReview({ variant, review, onRequest, busy, savedFacts, baseMarkdown }: { variant: Variant; review?: JobReview; onRequest: (text: string) => void; busy: boolean; savedFacts?: string[]; baseMarkdown?: string }) {
  const url = usePdfUrl(variant.pdf);
  const diff = useMemo(() => (baseMarkdown ? lineDiff(baseMarkdown, variant.markdown) : null), [baseMarkdown, variant.markdown]);
  const [request, setRequest] = useState('');
  return (
    <>
      {url && <iframe title="Tailored resume preview" src={url} className="h-[360px] w-full rounded-lg border border-line bg-white" />}
      <div className="flex flex-wrap items-center gap-3 text-[12px]">
        {review && (
          <span className="text-muted">
            {review.pages} {review.pages === 1 ? 'page' : 'pages'}, target {review.pageTarget}
          </span>
        )}
        {url && (
          <a className="text-brand-on-subtle underline-offset-2 hover:underline" href={url} target="_blank" rel="noreferrer">
            Open full preview
          </a>
        )}
      </div>
      {review?.overTarget && <Banner tone="warn">This is still longer than {review.pageTarget} {review.pageTarget === 1 ? 'page' : 'pages'}. Ask summit to cut more, or keep it as it is.</Banner>}
      {review?.problems.map((p) => (
        <Banner key={p} tone="warn">
          {p}
        </Banner>
      ))}
      {review && review.flagged.length > 0 && (
        <div className="rounded-lg border border-warn/40 bg-warn-soft p-2.5 text-[12.5px]">
          <p className="font-medium">Please confirm these. summit inferred them:</p>
          <ul className="mt-1 list-disc pl-4">
            {review.flagged.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}
      {((review && review.changes.length > 0) || (diff && (diff.added.length || diff.removed.length))) && (
        <details className="text-[12.5px]">
          <summary className="cursor-pointer text-muted">What changed?</summary>
          {review && review.changes.length > 0 && (
            <ul className="mt-1 list-disc pl-4">
              {review.changes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          )}
          {diff && (diff.added.length > 0 || diff.removed.length > 0) && (
            <>
              <p className="mt-2 text-[11.5px] text-muted">Lines that differ from your base resume:</p>
              <ul className="mt-1 max-h-56 overflow-auto rounded-lg border border-line bg-card p-2 font-mono text-[11px]">
                {diff.removed.map((l, i) => (
                  <li key={`r${i}`} className="text-error">{`− ${l}`}</li>
                ))}
                {diff.added.map((l, i) => (
                  <li key={`a${i}`} className="text-ok">{`+ ${l}`}</li>
                ))}
              </ul>
            </>
          )}
        </details>
      )}
      {review && (
        <details className="text-[12.5px]">
          <summary className="cursor-pointer text-muted">ATS text view</summary>
          <p className="mt-1 text-[11.5px] text-muted">This is the text an applicant tracking system reads from the PDF.</p>
          <pre className="mt-1 max-h-56 overflow-auto rounded-lg border border-line bg-card p-2 text-[11px] whitespace-pre-wrap">{review.atsText}</pre>
        </details>
      )}
      {savedFacts && savedFacts.length > 0 && <Banner tone="ok">Saved to your facts: {savedFacts.join('; ')}</Banner>}
      <form
        className="flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!request.trim()) return;
          onRequest(request.trim());
          setRequest('');
        }}
      >
        <input
          aria-label="Ask for a change"
          value={request}
          onChange={(e) => setRequest(e.target.value)}
          placeholder='For example "shorter summary"'
          className="flex-1 rounded-lg border border-line bg-surface px-2 py-1.5 text-[12.5px] focus-visible:outline-2 focus-visible:outline-focus"
        />
        <Button type="submit" variant="primary" busy={busy} disabled={!request.trim()}>
          Send
        </Button>
      </form>
    </>
  );
}
