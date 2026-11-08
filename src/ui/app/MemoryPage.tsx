import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { deleteBaseResume } from '../../lib/memory/baseResumes';
import { addFact, deleteFact, updateFact } from '../../lib/memory/facts';
import { db } from '../../lib/storage/db';
import type { BaseResume, FactEntry, FactKind } from '../../lib/types';
import { Button } from '../components/Button';
import { Field, Select } from '../components/Field';
import { languageName, longDate } from '../format';
import { BaseResumeEditor } from '../setup/BaseResumeEditor';
import { BaseResumeImport } from '../setup/ResumeStep';

function useLive<T>(query: () => Promise<T>, initial: T): T {
  const [v, setV] = useState<T>(initial);
  useEffect(() => {
    const sub = liveQuery(query).subscribe({ next: setV });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return v;
}

const GROUPS: { kind: FactKind; title: string; hint: string }[] = [
  { kind: 'correction', title: 'Corrections', hint: 'Where your base resume is wrong or out of date. These win over the resume.' },
  { kind: 'confirmed', title: 'Confirmed facts', hint: "Experience you confirmed that your base resume doesn't mention." },
  { kind: 'never_claim', title: 'Never claim', hint: 'Things summit must never put on a resume.' },
  { kind: 'preference', title: 'Preferences', hint: 'How you like your resumes written.' },
];

function FactItem({ f }: { f: FactEntry }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(f.text);
  return (
    <li className="flex items-start gap-2 border-b border-line py-2 text-[13px] last:border-0">
      {editing ? (
        <div className="flex flex-1 gap-2">
          <div className="flex-1">
            <Field label="Fact" value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          <Button
            variant="primary"
            className="self-end"
            disabled={!text.trim()}
            onClick={async () => {
              await updateFact(f.id, { text: text.trim() });
              setEditing(false);
            }}
          >
            Save
          </Button>
        </div>
      ) : (
        <>
          <div className="flex-1">
            <p>{f.text}</p>
            <p className="text-[11.5px] text-muted">
              {f.role ? `${f.role}, ` : ''}
              {longDate(f.date)}
            </p>
          </div>
          <Button variant="link" onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Button variant="link" className="text-muted" onClick={() => void deleteFact(f.id)}>
            Delete
          </Button>
        </>
      )}
    </li>
  );
}

function AddFact() {
  const [kind, setKind] = useState<FactKind>('confirmed');
  const [text, setText] = useState('');
  const [role, setRole] = useState('');
  return (
    <form
      className="flex flex-col gap-2 rounded-xl border border-line bg-card p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        await addFact({ kind, text: text.trim(), ...(role.trim() ? { role: role.trim() } : {}) }, 'manual');
        setText('');
        setRole('');
      }}
    >
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <Select label="Kind" value={kind} onChange={(e) => setKind(e.target.value as FactKind)}>
          {GROUPS.map((g) => (
            <option key={g.kind} value={g.kind}>
              {g.title}
            </option>
          ))}
        </Select>
        <Field label="Role (optional)" value={role} onChange={(e) => setRole(e.target.value)} placeholder="The job it belongs to" />
      </div>
      <Field label="New fact" value={text} onChange={(e) => setText(e.target.value)} />
      <Button type="submit" variant="accent" className="self-start" disabled={!text.trim()}>
        Add fact
      </Button>
    </form>
  );
}

function BaseResumes() {
  const resumes = useLive(() => db.baseResumes.toArray(), [] as BaseResume[]);
  const [replacing, setReplacing] = useState<string | 'new' | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-serif text-[18px] font-semibold">Base resumes</h2>
      <p className="text-[12.5px] text-muted">Each tailored resume starts from the base resume in the posting's language, or the English one.</p>
      <ul className="flex flex-col gap-2">
        {resumes.map((r) => (
          <li key={r.language} className="rounded-xl border border-line bg-card p-3">
            <div className="flex items-center gap-2">
              <h3 className="flex-1 text-[13px] font-semibold">{languageName(r.language)}</h3>
              <span className="text-[11.5px] text-muted">Updated {longDate(r.updatedAt)}</span>
              <Button variant="link" onClick={() => setEditing(r.language)}>
                Edit
              </Button>
              <Button variant="link" onClick={() => setReplacing(r.language)}>
                Replace
              </Button>
              {r.language !== 'en' && (
                <Button variant="link" className="text-muted" onClick={() => void deleteBaseResume(r.language)}>
                  Remove
                </Button>
              )}
            </div>
            <details className="mt-1 text-[12.5px]">
              <summary className="cursor-pointer text-muted">Show the Markdown</summary>
              <pre className="mt-2 max-h-72 overflow-auto rounded-lg border border-line bg-surface p-2 text-[11.5px] whitespace-pre-wrap">{r.markdown}</pre>
            </details>
            {editing === r.language && (
              <div className="mt-3">
                <BaseResumeEditor language={r.language} initial={r.markdown} onDone={() => setEditing(null)} />
              </div>
            )}
            {replacing === r.language && (
              <div className="mt-3">
                <BaseResumeImport fixedLanguage={r.language} onApproved={() => setReplacing(null)} />
              </div>
            )}
          </li>
        ))}
      </ul>
      {replacing === 'new' ? (
        <div className="rounded-xl border border-line bg-card p-3">
          <BaseResumeImport onApproved={() => setReplacing(null)} />
        </div>
      ) : (
        <Button className="self-start" onClick={() => setReplacing('new')}>
          Add a base resume in another language
        </Button>
      )}
    </section>
  );
}

export function MemoryPage() {
  const facts = useLive(() => db.facts.toArray(), [] as FactEntry[]);
  return (
    <div className="flex flex-col gap-6">
      <BaseResumes />
      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-[18px] font-semibold">Facts</h2>
        <p className="text-[12.5px] text-muted">Everything you told summit. It reads these before every resume; delete or fix anything that's wrong.</p>
        {GROUPS.map((g) => {
          const items = facts.filter((f) => f.kind === g.kind).sort((a, b) => b.date.localeCompare(a.date));
          return (
            <div key={g.kind}>
              <h3 className="text-[13px] font-semibold">{g.title}</h3>
              <p className="text-[11.5px] text-muted">{g.hint}</p>
              {items.length ? (
                <ul>
                  {items.map((f) => (
                    <FactItem key={f.id} f={f} />
                  ))}
                </ul>
              ) : (
                <p className="py-2 text-[12.5px] text-muted">None yet.</p>
              )}
            </div>
          );
        })}
        <AddFact />
      </section>
    </div>
  );
}
