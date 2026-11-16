import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { FieldReport } from '../../src/lib/fill/types';
import type { JobContext, Variant } from '../../src/lib/types';
import { JobView, type JobActions } from '../../src/ui/job/JobView';

const posting = {
  title: 'Senior Backend Engineer',
  company: 'Northwind',
  location: 'Remote (EU)',
  language: 'en',
  requirements: [
    { id: 'r1', tier: 'P1' as const, text: 'Go', keywords: ['Go'] },
    { id: 'r2', tier: 'P1' as const, text: 'Rust', keywords: ['Rust'] },
    { id: 'r3', tier: 'P2' as const, text: 'Kafka', keywords: ['Kafka'] },
  ],
};
const evidence = [
  { requirementId: 'r1', status: 'strong' as const, evidence: 'Go at Acme', source: 'base' as const },
  { requirementId: 'r2', status: 'gap' as const, evidence: '', source: 'none' as const },
  { requirementId: 'r3', status: 'partial' as const, evidence: 'NATS', source: 'base' as const },
];
const questions = [
  { id: 'q1', topic: 'Rust', requirementId: 'r2', kind: 'gap' as const, text: 'Have you used Rust?', options: [{ label: 'At work', fact: null }, { label: 'No', fact: null }] },
  { id: 'q2', topic: 'Kafka', requirementId: 'r3', kind: 'gap' as const, text: 'Have you run Kafka in production?', options: [{ label: 'Yes', fact: null }] },
];
const base: JobContext = { jobKey: 'greenhouse:1', url: 'https://job-boards.greenhouse.io/n/jobs/1', site: 'greenhouse', pageText: 'x', posting, evidence, questions, answered: [], step: 'questions', updatedAt: '' };
const variant: Variant = { id: 'v1', jobKey: 'greenhouse:1', applicationId: null, language: 'en', markdown: '# Jane', pdf: new Uint8Array([37]), version: 1, status: 'draft', fileBase: 'jane-doe-resume-northwind', createdAt: '', updatedAt: '' };
const review = { flagged: [], changes: ['Led with Go'], pages: 1, pageTarget: 1 as const, overTarget: false, problems: [], atsText: 'Jane Doe', fallbackLanguage: false };

function actions(): JobActions {
  return {
    advance: vi.fn(), paste: vi.fn(), answer: vi.fn(), skipQuestions: vi.fn(), write: vi.fn(), approve: vi.fn(),
    fillAgain: vi.fn(), focus: vi.fn(), download: vi.fn(), copyText: vi.fn(), updateOthers: vi.fn(), dismissOthers: vi.fn(),
    buy: vi.fn(), recheck: vi.fn(), closeJob: vi.fn(), analyze: vi.fn(),
  };
}

const ok = { canTailor: true, reason: 'ok' as const };
const view = (over: Partial<Parameters<typeof JobView>[0]>) => {
  const a = actions();
  const props = { ctx: base, gate: ok, actions: a, busy: null, error: null, canFill: true, ...over };
  const r = render(<JobView {...props} />);
  return { a, ...r, rerenderWith: (more: Partial<typeof props>) => r.rerender(<JobView {...props} {...more} />) };
};

describe('JobView', () => {
  it('shows coverage as covered out of all requirements', () => {
    view({});
    expect(screen.getByText('2 of 3 requirements')).toBeInTheDocument();
  });

  it('records an answer and hides that question once it is answered', async () => {
    const { a, rerenderWith } = view({});
    await userEvent.click(screen.getByRole('button', { name: 'At work' }));
    expect(a.answer).toHaveBeenCalledWith('q1', { optionIndex: 0 });
    rerenderWith({ ctx: { ...base, answered: ['q1'] } });
    expect(screen.queryByText('Have you used Rust?')).toBeNull();
    expect(screen.getByText('Have you run Kafka in production?')).toBeInTheDocument();
  });

  it('sends a typed answer', async () => {
    const { a } = view({});
    const card = screen.getByText('Have you used Rust?').closest('article')!;
    await userEvent.type(within(card).getByLabelText('Your answer'), 'Side projects, a year');
    await userEvent.click(within(card).getByRole('button', { name: 'Save answer' }));
    expect(a.answer).toHaveBeenCalledWith('q1', { freeText: 'Side projects, a year' });
  });

  it('"Skip questions" skips, and once nothing is open the resume step offers to tailor', async () => {
    const { a, rerenderWith } = view({});
    await userEvent.click(screen.getByRole('button', { name: 'Skip questions' }));
    expect(a.skipQuestions).toHaveBeenCalled();
    rerenderWith({ ctx: { ...base, answered: ['q1', 'q2'] } });
    await userEvent.click(screen.getByRole('button', { name: 'Tailor resume' }));
    expect(a.write).toHaveBeenCalledWith();
  });

  it('on LinkedIn the resume is only approved, never filled', () => {
    view({ ctx: { ...base, site: 'linkedin', step: 'written', answered: ['q1', 'q2'], variantId: 'v1', review }, variant, canFill: false });
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /fill/i })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Fill the form' })).toBeNull();
  });

  it('on fill-capable sites the primary action approves and fills', async () => {
    const { a } = view({ ctx: { ...base, step: 'written', answered: ['q1', 'q2'], variantId: 'v1', review }, variant });
    await userEvent.click(screen.getByRole('button', { name: 'Approve & fill form' }));
    expect(a.approve).toHaveBeenCalled();
  });

  it('shows the exact lines that differ from the base resume under "What changed?"', () => {
    view({ ctx: { ...base, step: 'written', answered: ['q1', 'q2'], variantId: 'v1', review }, variant: { ...variant, markdown: '# Jane\n- Led with Go' }, baseMarkdown: '# Jane\n- Worked on Go' });
    expect(screen.getByText('+ - Led with Go')).toBeInTheDocument();
    expect(screen.getByText('− - Worked on Go')).toBeInTheDocument();
  });

  it('sends change requests for the resume', async () => {
    const { a } = view({ ctx: { ...base, step: 'written', answered: ['q1', 'q2'], variantId: 'v1', review }, variant });
    await userEvent.type(screen.getByLabelText('Ask for a change'), 'Shorter summary');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(a.write).toHaveBeenCalledWith('Shorter summary');
  });

  it('locks tailoring when the license has expired', () => {
    view({ ctx: { ...base, answered: ['q1', 'q2'] }, gate: { canTailor: false, reason: 'expired' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Your summit license has expired');
    expect(screen.getByRole('button', { name: 'Tailor resume' })).toBeDisabled();
  });

  it('sends a device without a license to Settings, and hides Buy when the build has no checkout link', async () => {
    const openSettings = vi.fn();
    const a = { ...actions(), buy: undefined, openSettings };
    render(<JobView ctx={base} gate={{ canTailor: false, reason: 'no_license' }} actions={a} busy={null} error={null} canFill />);
    expect(screen.getByRole('alert')).toHaveTextContent("summit isn't activated on this device. Add a license key in Settings.");
    expect(screen.queryByRole('button', { name: 'Buy summit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Re-check license' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Open Settings' }));
    expect(openSettings).toHaveBeenCalled();
  });

  it('shows a failed step with its message and a retry', async () => {
    const { a } = view({ ctx: { ...base, step: 'extracted', evidence: undefined, questions: undefined, error: { step: 'extracted', kind: 'rate_limit', message: 'Anthropic is limiting requests right now.' } } });
    expect(screen.getByRole('alert')).toHaveTextContent('Anthropic is limiting requests right now.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(a.advance).toHaveBeenCalled();
  });

  it('offers a retry when there was no base resume yet', async () => {
    const { a } = view({ ctx: { ...base, step: 'extracted', evidence: undefined, questions: undefined, error: { step: 'extracted', kind: 'no_base_resume', message: 'Add and approve a base resume in Memory first.' } } });
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(a.advance).toHaveBeenCalled();
  });

  it('says which language the resume is in when it falls back', () => {
    view({ fallback: { missing: 'German', used: 'English' } });
    expect(screen.getByText('You have no German base resume, so this resume is in English.')).toBeInTheDocument();
  });

  it('waits for "Analyze this posting" on a posting the panel only followed to', async () => {
    const { a } = view({ ctx: { ...base, step: 'read', posting: undefined, evidence: undefined, questions: undefined }, needsStart: true });
    await userEvent.click(screen.getByRole('button', { name: 'Analyze this posting' }));
    expect(a.analyze).toHaveBeenCalled();
    expect(screen.queryByText('Reading the posting…')).toBeNull();
  });

  it('offers a paste box when the page had no posting text', async () => {
    const { a } = view({ ctx: { ...base, step: 'read', posting: undefined, evidence: undefined, questions: undefined, error: { step: 'read', kind: 'too_short', message: 'x' } } });
    await userEvent.type(screen.getByLabelText('Paste the job posting'), 'Backend Engineer at Acme. Requirements: Go.');
    await userEvent.click(screen.getByRole('button', { name: 'Use this text' }));
    expect(a.paste).toHaveBeenCalledWith('Backend Engineer at Acme. Requirements: Go.');
  });

  it('lists fill results and jumps through the fields that need a look, in order', async () => {
    const reports: FieldReport[] = [
      { index: 0, label: 'First name', status: 'filled', value: 'Jane' },
      { index: 1, label: 'Current location', status: 'check', value: 'Berlin' },
      { index: 2, label: 'Email', status: 'filled', value: 'j@x.io' },
      { index: 3, label: 'Why Northwind?', status: 'you' },
    ];
    const { a } = view({ ctx: { ...base, step: 'approved', answered: ['q1', 'q2'], variantId: 'v1', review }, variant: { ...variant, status: 'approved' }, fill: { reports } });
    const fill = screen.getByRole('region', { name: 'Fill the form' });
    expect(within(fill).getByText('2 of 4 filled')).toBeInTheDocument();
    expect(within(fill).getByText('Why Northwind?').closest('li')).toHaveAttribute('data-status', 'you');
    const jump = screen.getByRole('button', { name: 'Jump to next flagged field' });
    await userEvent.click(jump);
    await userEvent.click(jump);
    await userEvent.click(jump);
    expect(vi.mocked(a.focus).mock.calls.map((c) => c[0])).toEqual([1, 3, 1]);
  });

  it('asks before updating other unsent resumes after a correction', async () => {
    const { a } = view({ ctx: { ...base, step: 'written', answered: ['q1', 'q2'], variantId: 'v1', review }, variant, othersToUpdate: 2 });
    expect(screen.getByText('This correction also affects 2 unsent resumes. Update them?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Update them' }));
    expect(a.updateOthers).toHaveBeenCalled();
  });
});
