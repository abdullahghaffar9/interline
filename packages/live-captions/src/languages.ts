export const LANGUAGES = {
  en: { name: 'English', native: 'English', dir: 'ltr' },
  es: { name: 'Spanish', native: 'Español', dir: 'ltr' },
  fr: { name: 'French', native: 'Français', dir: 'ltr' },
  de: { name: 'German', native: 'Deutsch', dir: 'ltr' },
  ur: { name: 'Urdu', native: 'اردو', dir: 'rtl' },
} as const;

export type Lang = keyof typeof LANGUAGES;

export const isLang = (value: unknown): value is Lang => typeof value === 'string' && Object.hasOwn(LANGUAGES, value);

/** Mozilla trains every model to or from English, so Spanish to Urdu is Spanish to English to Urdu. */
export function route(from: Lang, to: Lang): string[] {
  if (from === to) return [];
  return from === 'en' || to === 'en' ? [`${from}-${to}`] : [`${from}-en`, `en-${to}`];
}
