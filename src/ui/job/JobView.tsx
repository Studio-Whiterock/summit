import { useState, type ReactNode } from 'react';
import type { Gate } from '../../lib/license/gate';
import type { FieldReport } from '../../lib/fill/types';
import { canFill as canFillSite, isReadOnly } from '../../lib/sites/detect';
import type { JobContext, SiteId, Variant } from '../../lib/types';
import { Banner } from '../components/Banner';
import { Button } from '../components/Button';
import { Pill } from '../components/Pill';
import { Section, type SectionState } from '../components/Section';
import { Panel } from '../Panel';
import { Coverage, coverageCount } from './Coverage';
import { FillResults, flaggedIndexes } from './FillResults';
import { Questions, type Answer } from './Questions';
import { ResumeReview } from './ResumeReview';

export interface JobActions {
  advance(): void;
  /** Start analyzing a posting the panel only followed to (it isn't analyzed automatically). */
  analyze?(): void;
  paste(text: string): void;
  answer(questionId: string, answer: Answer): void;
  skipQuestions(): void;
  write(request?: string): void;
  approve(): void;
  fillAgain(): void;
  focus(index: number): void;
  download(): void;
  copyText(): void;
  updateOthers(): void;
  dismissOthers(): void;
  /** Missing when the build has no checkout link. */
  buy?(): void;
  recheck(): void;
  closeJob(): void;
  openSettings?(): void;
}

export interface JobViewProps {
  ctx: JobContext;
  variant?: Variant;
  gate: Gate;
  actions: JobActions;
  busy: 'writing' | 'approving' | 'filling' | 'answering' | null;
  error: string | null;
  fill?: { reports: FieldReport[] } | null;
  notice?: ReactNode;
  /** No base resume in the posting's language: the language that was missing and the one used instead. */
  fallback?: { missing: string; used: string } | null;
  othersToUpdate?: number;
  savedFacts?: string[];
  workdayStep?: boolean;
  /** The base resume this job's resume was written from, for the line diff. */
  baseMarkdown?: string;
  /** This posting hasn't been analyzed and won't be until the user asks (it costs AI calls). */
  needsStart?: boolean;
  /** The open tab has a form summit fills, possibly in an embedded frame. Defaults to the job's own site. */
  canFill?: boolean;
}

const SITE_NAMES: Record<SiteId, string> = {
  greenhouse: 'Greenhouse',
  lever: 'Lever',
  ashby: 'Ashby',
  workday: 'Workday',
  linkedin: 'LinkedIn',
  indeed: 'Indeed',
  generic: 'Job page',
};

const LOCKED: Record<Exclude<Gate['reason'], 'ok' | 'grace'>, string> = {
  expired: 'Your summit license has expired. Buy summit to keep tailoring. Your data, export and sync still work.',
  no_license: "summit isn't activated on this device. Add a license key in Settings.",
  recheck_needed: "summit hasn't been able to check your license for 30 days. Connect to the internet and re-check it.",
  disabled: 'This license key has been disabled. Contact support or buy a new key.',
};

function LockedBanner({ gate, actions }: { gate: Gate; actions: JobActions }) {
  if (gate.canTailor) return null;
  const reason = gate.reason as keyof typeof LOCKED;
  return (
    <Banner
      tone="error"
      action={
        <div className="flex flex-col gap-1">
          {actions.buy && (
            <Button variant="accent" onClick={actions.buy}>
              Buy summit
            </Button>
          )}
          {gate.reason === 'no_license' && actions.openSettings ? (
            <Button onClick={actions.openSettings}>Open Settings</Button>
          ) : (
            <Button onClick={actions.recheck}>Re-check license</Button>
          )}
        </div>
      }
    >
      {LOCKED[reason]}
    </Banner>
  );
}

function PasteBox({ onPaste }: { onPaste: (text: string) => void }) {
  const [text, setText] = useState('');
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[12.5px] text-muted">summit couldn't find a job posting on this page. Paste the posting text instead.</p>
      <label htmlFor="paste-posting" className="text-[12px] font-medium">
        Paste the job posting
      </label>
      <textarea id="paste-posting" rows={6} value={text} onChange={(e) => setText(e.target.value)} className="rounded-lg border border-line bg-card p-2 text-[12.5px] focus-visible:outline-2 focus-visible:outline-clay" />
      <Button variant="accent" disabled={text.trim().length < 30} onClick={() => onPaste(text.trim())}>
        Use this text
      </Button>
    </div>
  );
}

export function JobView(p: JobViewProps) {
  const { ctx, variant, gate, actions, busy } = p;
  const canFill = p.canFill ?? canFillSite(ctx.site);
  const open = (ctx.questions ?? []).filter((q) => !ctx.answered.includes(q.id));
  const analyzing = ctx.step === 'read' || ctx.step === 'extracted' || ctx.step === 'mapped';
  const readyToWrite = ctx.step === 'questions' && open.length === 0 && !variant;
  const approved = ctx.step === 'approved' && variant?.status !== 'draft';
  const [jump, setJump] = useState(-1);
  const flagged = p.fill ? flaggedIndexes(p.fill.reports) : [];

  const analysisState: SectionState = analyzing ? 'active' : 'done';
  const questionsState: SectionState = analyzing ? 'waiting' : open.length ? 'active' : 'done';
  const resumeState: SectionState = analyzing || open.length ? 'waiting' : approved ? 'done' : 'active';
  const fillState: SectionState = approved ? 'active' : 'waiting';

  const nextFlagged = () => {
    if (!flagged.length) return;
    const i = (jump + 1) % flagged.length;
    setJump(i);
    actions.focus(flagged[i]!);
  };

  let footer: ReactNode = null;
  if (p.needsStart)
    footer = (
      <Button variant="accent" className="flex-1" disabled={!gate.canTailor} onClick={() => actions.analyze?.()}>
        Analyze this posting
      </Button>
    );
  else if (analyzing && !ctx.error) footer = <Button className="flex-1" disabled>Reading the posting…</Button>;
  else if (!analyzing && open.length) footer = <Button className="flex-1" onClick={actions.skipQuestions}>Skip questions</Button>;
  else if (readyToWrite)
    footer = (
      <Button variant="accent" className="flex-1" busy={busy === 'writing'} disabled={!gate.canTailor} onClick={() => actions.write()}>
        Tailor resume
      </Button>
    );
  else if (variant && !approved)
    footer = (
      <Button variant="accent" className="flex-1" busy={busy === 'approving' || busy === 'filling'} disabled={busy === 'writing'} onClick={actions.approve}>
        {canFill ? 'Approve & fill form' : 'Approve'}
      </Button>
    );
  else if (approved && canFill)
    footer = (
      <>
        <Button className="flex-1" disabled={!flagged.length} onClick={nextFlagged}>
          Jump to next flagged field
        </Button>
        <Button busy={busy === 'filling'} disabled={!gate.canTailor} onClick={actions.fillAgain}>
          Fill again
        </Button>
      </>
    );
  else if (approved)
    footer = (
      <>
        <Button variant="accent" className="flex-1" onClick={actions.download}>
          Download PDF
        </Button>
        <Button className="flex-1" onClick={actions.copyText}>
          Copy text
        </Button>
      </>
    );

  const analysisError = ctx.error && analyzing ? ctx.error : null;
  const cov = ctx.evidence ? coverageCount(ctx.evidence) : null;

  return (
    <Panel
      header={
        <>
          {actions.openSettings && (
            <Button variant="link" className="text-[12px]" onClick={actions.openSettings}>
              Settings
            </Button>
          )}
          <Button variant="link" className="text-[12px] text-muted" onClick={actions.closeJob}>
            Close job
          </Button>
        </>
      }
      footer={footer}
    >
      <div className="flex flex-col gap-0.5 px-1">
        <div className="flex items-start gap-2">
          <h1 className="flex-1 font-serif text-[17px] leading-snug font-semibold">{ctx.posting?.title ?? 'Job posting'}</h1>
          <Pill>{SITE_NAMES[ctx.site]}</Pill>
        </div>
        {ctx.posting && (
          <p className="text-[12px] text-muted">
            {ctx.posting.company}
            {ctx.posting.location ? `, ${ctx.posting.location}` : ''}
          </p>
        )}
      </div>

      <LockedBanner gate={gate} actions={actions} />
      {p.notice}
      {p.error && <Banner tone="error">{p.error}</Banner>}

      {analysisState === 'active' ? (
        <Section n={1} title="Coverage" state="active">
          {analysisError?.kind === 'too_short' ? (
            <PasteBox onPaste={actions.paste} />
          ) : analysisError ? (
            <Banner
              tone="error"
              action={
                <Button onClick={actions.advance} disabled={!gate.canTailor}>
                  Try again
                </Button>
              }
            >
              {analysisError.message}
            </Banner>
          ) : (
            <p className="text-[12.5px] text-muted">
              {p.needsStart
                ? 'summit reads this posting and matches it to your experience when you ask. That uses your AI provider.'
                : ctx.step === 'read'
                  ? 'Reading the posting…'
                  : ctx.step === 'extracted'
                    ? 'Matching it to your experience…'
                    : 'Looking for gaps to ask you about…'}
            </p>
          )}
        </Section>
      ) : (
        ctx.posting && ctx.evidence && <Coverage posting={ctx.posting} evidence={ctx.evidence} />
      )}

      {p.fallback && <Banner tone="info">{`You have no ${p.fallback.missing} base resume, so this resume is in ${p.fallback.used}.`}</Banner>}

      <Section n={2} title="Questions" state={questionsState} summary={questionsState === 'done' ? `${ctx.answered.length} answered` : open.length ? `${open.length} open` : undefined}>
        <Questions questions={open} disabled={busy === 'answering' || !gate.canTailor} onAnswer={actions.answer} />
      </Section>

      <Section n={3} title="Tailored resume" state={resumeState} summary={resumeState === 'done' ? 'Approved' : busy === 'writing' ? 'Writing…' : undefined}>
        {p.othersToUpdate ? (
          <Banner
            tone="warn"
            action={
              <div className="flex flex-col gap-1">
                <Button variant="accent" onClick={actions.updateOthers}>
                  Update them
                </Button>
                <Button onClick={actions.dismissOthers}>Not now</Button>
              </div>
            }
          >
            {`This correction also affects ${p.othersToUpdate} unsent resumes. Update them?`}
          </Banner>
        ) : null}
        {variant ? (
          <ResumeReview variant={variant} review={ctx.review} busy={busy === 'writing'} savedFacts={p.savedFacts} baseMarkdown={p.baseMarkdown} onRequest={(t) => actions.write(t)} />
        ) : (
          <p className="text-[12.5px] text-muted">
            {busy === 'writing' ? 'Writing your tailored resume and checking every claim against your sources…' : `summit writes a resume for this job from your base resume${cov ? ` and checks every claim against your sources` : ''}.`}
          </p>
        )}
      </Section>
      {approved && variant && (
        <details className="px-1 text-[12.5px]">
          <summary className="cursor-pointer text-muted">Show or change the resume</summary>
          <div className="mt-2 flex flex-col gap-2.5">
            <ResumeReview variant={variant} review={ctx.review} busy={busy === 'writing'} savedFacts={p.savedFacts} baseMarkdown={p.baseMarkdown} onRequest={(t) => actions.write(t)} />
          </div>
        </details>
      )}

      {canFill ? (
        <Section n={4} title="Fill the form" state={fillState} summary={p.fill ? `${p.fill.reports.filter((r) => r.status === 'filled').length} of ${p.fill.reports.length} filled` : undefined}>
          {p.workdayStep && (
            <Banner tone="info" action={<Button onClick={actions.fillAgain}>Fill this page</Button>}>
              Workday moved to a new page.
            </Banner>
          )}
          {p.fill ? <FillResults reports={p.fill.reports} /> : <p className="text-[12.5px] text-muted">{busy === 'filling' ? 'Filling the form…' : 'Open the application form, then choose Fill again.'}</p>}
        </Section>
      ) : (
        <Section n={4} title="Apply" state={fillState}>
          <p className="text-[12.5px] text-muted">
            {isReadOnly(ctx.site)
              ? `summit doesn't fill forms on ${SITE_NAMES[ctx.site]}. Download the PDF and attach it yourself. If you choose "Apply on company website", summit can fill that form.`
              : 'Download the PDF or copy the text and add it to the application yourself.'}
          </p>
        </Section>
      )}
    </Panel>
  );
}
