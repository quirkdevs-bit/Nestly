import words from './words.json';

export type Language = 'en' | 'as' | 'bn' | 'hi';
export type Phrase = keyof typeof words;

export const languages: { id: Language; name: string }[] = [
  { id: 'en', name: 'English' },
  { id: 'as', name: 'অসমীয়া' },
  { id: 'bn', name: 'বাংলা' },
  { id: 'hi', name: 'हिन्दी' },
];

export const isLanguage = (value: unknown): value is Language =>
  languages.some((l) => l.id === value);

/** Phrases are looked up by their English text. `{0}`, `{1}` are filled with values that are never translated. */
export function translate(language: Language, phrase: Phrase, ...values: (string | number)[]) {
  const text = language === 'en' ? phrase : words[phrase][language];
  return text.replace(/\{(\d)\}/g, (_, i) => String(values[Number(i)] ?? ''));
}

const months = [
  '{0} January', '{0} February', '{0} March', '{0} April', '{0} May', '{0} June',
  '{0} July', '{0} August', '{0} September', '{0} October', '{0} November', '{0} December',
] as const satisfies readonly Phrase[];

/** `2026-12-31` becomes "31 December" in the chosen language. Digits stay 0-9. */
export function formatDay(language: Language, isoDate: string) {
  const [, month, day] = isoDate.split('-').map(Number);
  return translate(language, months[month - 1], day);
}

/** `2026-12` becomes "December" in the chosen language. */
export function formatMonth(language: Language, isoMonth: string) {
  return translate(language, months[Number(isoMonth.split('-')[1]) - 1]).trim();
}

/** `2026-12-23T09:12` becomes "9:12 in the morning". */
export function formatClock(language: Language, isoTime: string) {
  const clock = isoTime.split('T')[1];
  const hour = Number(clock.slice(0, 2));
  const part = hour < 12 ? '{0} in the morning' : hour < 17 ? '{0} in the afternoon' : '{0} in the evening';
  return translate(language, part, `${hour % 12 || 12}:${clock.slice(3, 5)}`);
}

/** Milliseconds as this phone's own date and time, such as `2026-12-23T09:12`. */
export function localIso(at: number) {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}

export const todayIso = () => localIso(Date.now()).slice(0, 10);

/** `2026-12-30` and 3 give `2027-01-02`. */
export function addDays(isoDate: string, days: number) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** `2026-12` and 1 give `2027-01`. */
export function addMonths(isoMonth: string, months: number) {
  const [year, month] = isoMonth.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 7);
}

export const isToday = (isoTime: string) => isoTime.slice(0, 10) === localIso(Date.now()).slice(0, 10);

/** `2026-12-23T09:12` becomes "Today, 9:12 in the morning". Older days show their date. */
export function formatWhen(language: Language, isoTime: string, now = new Date()) {
  const [date] = isoTime.split('T');
  const [year, month, day] = date.split('-').map(Number);
  const time = formatClock(language, isoTime);
  const daysAgo = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(year, month - 1, day).getTime()) / 86_400_000);
  if (daysAgo === 0) return translate(language, 'Today, {0}', time);
  if (daysAgo === 1) return translate(language, 'Yesterday, {0}', time);
  return `${formatDay(language, date)}, ${time}`;
}

/** Indian grouping: 504500 becomes ₹5,04,500, and -500 becomes −₹500. */
export function formatRupees(amount: number) {
  const digits = String(Math.abs(Math.round(amount)));
  const head = digits.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ',');
  return `${amount < 0 ? '−' : ''}₹${head ? `${head},` : ''}${digits.slice(-3)}`;
}

export function greeting(hour: number) {
  if (hour >= 4 && hour < 12) return 'Good morning, {0}' as const;
  if (hour >= 12 && hour < 17) return 'Good afternoon, {0}' as const;
  return 'Good evening, {0}' as const;
}
