import { useState } from 'react';
import type { GapQuestion } from '../../lib/types';
import { Button } from '../components/Button';

export type Answer = { optionIndex: number } | { freeText: string } | 'skip';

function QuestionCard({ q, onAnswer, disabled }: { q: GapQuestion; onAnswer: (a: Answer) => void; disabled: boolean }) {
  const [text, setText] = useState('');
  return (
    <article className="flex flex-col gap-2 rounded-lg bg-brand-subtle p-2.5">
      <p className="text-[13px]">{q.text}</p>
      {q.options.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {q.options.map((o, i) => (
            <button
              key={o.label}
              type="button"
              disabled={disabled}
              onClick={() => onAnswer({ optionIndex: i })}
              className="rounded-full border border-brand bg-card px-2.5 py-0.5 text-[12px] text-brand-on-subtle hover:bg-brand hover:text-brand-on focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-45"
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-1.5">
        <input
          aria-label="Your answer"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Or answer in your own words"
          className="flex-1 rounded-lg border border-line bg-card px-2 py-1.5 text-[12.5px] focus-visible:outline-2 focus-visible:outline-focus"
        />
        <Button disabled={disabled || !text.trim()} onClick={() => onAnswer({ freeText: text.trim() })}>
          Save answer
        </Button>
      </div>
      <Button variant="link" className="self-start text-[12px]" disabled={disabled} onClick={() => onAnswer('skip')}>
        Skip
      </Button>
    </article>
  );
}

export function Questions({ questions, onAnswer, disabled }: { questions: GapQuestion[]; onAnswer: (id: string, a: Answer) => void; disabled: boolean }) {
  return (
    <>
      <p className="text-[12px] text-muted">Your answers are saved to your facts, so summit won't ask again.</p>
      {questions.map((q) => (
        <QuestionCard key={q.id} q={q} disabled={disabled} onAnswer={(a) => onAnswer(q.id, a)} />
      ))}
    </>
  );
}
