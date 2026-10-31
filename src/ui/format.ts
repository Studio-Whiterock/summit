export const longDate = (iso: string) => new Date(iso).toLocaleDateString('en', { month: 'long', day: 'numeric', year: 'numeric' });

export const languageName = (code: string) => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
};

export const RESUME_LANGUAGES = ['en', 'de', 'fr', 'es', 'it', 'nl', 'pt', 'tr', 'pl', 'sv', 'da', 'no', 'fi', 'cs', 'ru', 'uk', 'el'];

export const money = (n: number) => `$${n < 0.1 ? n.toFixed(3) : n.toFixed(2)}`;
