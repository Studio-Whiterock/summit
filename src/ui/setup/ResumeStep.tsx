import { useState } from 'react';
import { extractText } from '../../lib/ingest/extract';
import { putBaseResume } from '../../lib/memory/baseResumes';
import { bootstrapBaseResume } from '../../lib/pipeline/write';
import { parseResume } from '../../lib/resume/parse';
import { renderResumePdf } from '../../lib/resume/pdf';
import { db } from '../../lib/storage/db';
import { preferences as preferencesItem, profile as profileItem } from '../../lib/storage/settings';
import type { Paper, Preferences, SupportingDoc } from '../../lib/types';
import { Banner } from '../components/Banner';
import { Button } from '../components/Button';
import { Select } from '../components/Field';
import { languageName, RESUME_LANGUAGES } from '../format';
import { usePdfUrl } from '../hooks';
import { MarkdownEditor } from './BaseResumeEditor';
import { StepFrame } from './StepFrame';

const ACCEPT = '.pdf,.docx,.md,.markdown,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/markdown,text/plain';

/** Upload an existing resume, convert it to the base format without tailoring, and have the user confirm it. */
export function BaseResumeImport({ onApproved, fixedLanguage }: { onApproved: () => void; fixedLanguage?: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [extras, setExtras] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ markdown: string; pdf: Uint8Array; docs: SupportingDoc[] } | null>(null);
  const [language, setLanguage] = useState(fixedLanguage ?? 'en');
  const [pageTarget, setPageTarget] = useState<Preferences['pageTarget']>('auto');
  const [paper, setPaper] = useState<Paper>('letter');
  const pdfUrl = usePdfUrl(result?.pdf);

  async function convert() {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const prefs = await preferencesItem.getValue();
      setPageTarget(prefs.pageTarget);
      setPaper(prefs.paper);
      const person = await profileItem.getValue();
      const { text } = await extractText(file);
      const docs: SupportingDoc[] = [];
      for (const f of extras) docs.push({ id: crypto.randomUUID(), name: f.name, text: (await extractText(f)).text });
      const converted = await bootstrapBaseResume(text, docs, person ?? { firstName: '', lastName: '', email: '', phone: '', city: '', country: '' });
      if (!fixedLanguage) setLanguage(converted.language);
      const pdf = await renderResumePdf(parseResume(converted.markdown), { paper: prefs.paper });
      setResult({ markdown: converted.markdown, pdf, docs });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function approve() {
    if (!result) return;
    await putBaseResume({ language, markdown: result.markdown, approved: true, updatedAt: new Date().toISOString() });
    if (result.docs.length) await db.supportingDocs.bulkPut(result.docs);
    const prefs = await preferencesItem.getValue();
    await preferencesItem.setValue({ ...prefs, pageTarget, paper });
    onApproved();
  }

  if (!result) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="base-resume-file" className="text-[12px] font-medium">
            Your current resume
          </label>
          <input id="base-resume-file" type="file" accept={ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-[12.5px]" />
          <span className="text-[11.5px] text-muted">PDF, Word, Markdown or plain text. A LinkedIn "Save to PDF" export works too.</span>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="supporting-files" className="text-[12px] font-medium">
            Supporting documents (optional)
          </label>
          <input id="supporting-files" type="file" multiple accept={ACCEPT} onChange={(e) => setExtras(Array.from(e.target.files ?? []))} className="text-[12.5px]" />
          <span className="text-[11.5px] text-muted">GitHub or project READMEs, an older resume. summit uses them as evidence, never to invent claims.</span>
        </div>
        {error && <Banner tone="error">{error}</Banner>}
        <Button variant="accent" busy={busy} disabled={!file} onClick={convert}>
          Convert
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Banner tone="warn">Check this carefully. Every tailored resume starts from it, so a mistake here shows up everywhere.</Banner>
      {pdfUrl && <iframe title="Base resume preview" src={pdfUrl} className="h-[420px] w-full rounded-lg border border-line bg-white" />}
      <details className="text-[12.5px]">
        <summary className="cursor-pointer text-muted">Fix something by hand</summary>
        <div className="mt-2 flex flex-col gap-2">
          <MarkdownEditor value={result.markdown} onChange={(markdown) => setResult({ ...result, markdown })} />
          <Button
            className="self-start"
            onClick={async () => setResult({ ...result, pdf: await renderResumePdf(parseResume(result.markdown), { paper }) })}
          >
            Update preview
          </Button>
        </div>
      </details>
      <div className="grid grid-cols-3 gap-2">
        <Select label="Language" value={language} disabled={!!fixedLanguage} onChange={(e) => setLanguage(e.target.value)}>
          {[...new Set([language, ...RESUME_LANGUAGES])].map((l) => (
            <option key={l} value={l}>
              {languageName(l)}
            </option>
          ))}
        </Select>
        <Select label="Pages" value={String(pageTarget)} onChange={(e) => setPageTarget(e.target.value === 'auto' ? 'auto' : (Number(e.target.value) as 1 | 2))}>
          <option value="auto">By experience</option>
          <option value="1">1 page</option>
          <option value="2">2 pages</option>
        </Select>
        <Select label="Paper" value={paper} onChange={(e) => setPaper(e.target.value as Paper)}>
          <option value="letter">US Letter</option>
          <option value="a4">A4</option>
        </Select>
      </div>
      <div className="flex gap-2">
        <Button onClick={() => setResult(null)}>Upload again</Button>
        <Button variant="primary" className="flex-1" onClick={approve}>
          Looks right
        </Button>
      </div>
    </div>
  );
}

export function ResumeStep({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  return (
    <StepFrame
      step="resume"
      title="Your base resume"
      intro="summit converts your resume into its working format without tailoring it, then every application starts from this copy."
      footer={<Button onClick={onBack}>Back</Button>}
    >
      <BaseResumeImport onApproved={onNext} />
    </StepFrame>
  );
}
