import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'accent' | 'quiet' | 'link';

const STYLES: Record<Variant, string> = {
  primary: 'bg-ink text-white border border-ink hover:bg-black',
  accent: 'bg-clay text-white border border-clay hover:brightness-95',
  quiet: 'bg-card text-ink border border-line hover:border-muted',
  link: 'text-clay underline-offset-2 hover:underline px-0 py-0 border-0 bg-transparent',
};

export function Button({ variant = 'quiet', busy, className = '', children, disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  const shape = variant === 'link' ? '' : 'rounded-lg px-3 py-2 font-semibold';
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`${shape} text-[12.5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clay disabled:cursor-not-allowed disabled:opacity-45 ${STYLES[variant]} ${className}`}
    >
      {children}
    </button>
  );
}
