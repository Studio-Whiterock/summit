import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';

const INPUT = 'w-full rounded-lg border border-line bg-card px-2.5 py-2 text-[13px] text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-focus';

function Labeled({ label, hint, control }: { label: string; hint?: ReactNode; control: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-[12px] font-medium text-ink">
        {label}
      </label>
      {control(id)}
      {hint && <div className="text-[11.5px] text-muted">{hint}</div>}
    </div>
  );
}

export function Field({ label, hint, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode }) {
  return <Labeled label={label} hint={hint} control={(id) => <input id={id} className={INPUT} {...rest} />} />;
}

export function Select({ label, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return <Labeled label={label} control={(id) => <select id={id} className={INPUT} {...rest} />} />;
}
