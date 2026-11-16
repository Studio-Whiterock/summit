import { useMemo, useState } from 'react';
import { putBaseResume } from '../../lib/memory/baseResumes';
import { driftProblems } from '../../lib/resume/check';
import { parseResume } from '../../lib/resume/parse';
import { renderResumePdf } from '../../lib/resume/pdf';
import { preferences as preferencesItem } from '../../lib/storage/settings';
import { Banner } from '../components/Banner';
import { Button } from '../components/Button';
import { usePdfUrl } from '../hooks';

/** Live warnings for Markdown the resume format would print literally. */
export function MarkdownProblems({ markdown }: { markdown: string }) {
  const problems = useMemo(() => driftProblems(parseResume(markdown)), [markdown]);
  if (!problems.length) return null;
  return (
    <div className="rounded-lg border border-warn/40 bg-warn-soft p-2.5 text-[12px]">
      <ul className="list-disc pl-4">
        {problems.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </div>
  );
}

export function MarkdownEditor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="base-resume-md" className="text-[12px] font-medium">
        Base resume Markdown
      </label>
      <textarea
        id="base-resume-md"
        rows={16}
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-lg border border-line bg-surface p-2 font-mono text-[11.5px] leading-relaxed focus-visible:outline-2 focus-visible:outline-focus"
      />
      <span className="text-[11.5px] text-muted">Format: # name, a contact line, ## sections, **Title** | Company | Location | Dates, and - bullets.</span>
      <MarkdownProblems markdown={value} />
    </div>
  );
}

/** Edit a saved base resume by hand, preview it, and save it as approved. */
export function BaseResumeEditor({ language, initial, onDone }: { language: string; initial: string; onDone: () => void }) {
  const [md, setMd] = useState(initial);
  const [pdf, setPdf] = useState<Uint8Array | null>(null);
  const [error, setError] = useState<string | null>(null);
  const url = usePdfUrl(pdf);

  async function preview() {
    try {
      const prefs = await preferencesItem.getValue();
      setPdf(await renderResumePdf(parseResume(md), { paper: prefs.paper }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <MarkdownEditor value={md} onChange={setMd} />
      {url && <iframe title="Base resume preview" src={url} className="h-[420px] w-full rounded-lg border border-line bg-white" />}
      {error && <Banner tone="error">{error}</Banner>}
      <div className="flex gap-2">
        <Button onClick={onDone}>Cancel</Button>
        <Button onClick={preview}>Update preview</Button>
        <Button
          variant="primary"
          disabled={!md.trim()}
          onClick={async () => {
            await putBaseResume({ language, markdown: md.trim(), approved: true, updatedAt: new Date().toISOString() });
            onDone();
          }}
        >
          Save base resume
        </Button>
      </div>
    </div>
  );
}
