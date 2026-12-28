import type { useLanguage } from './language';
import { addDays, todayIso } from './translate';

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

/** "Today", "Yesterday", or "Friday, 25 December". */
export function dayName({ t, day }: Pick<ReturnType<typeof useLanguage>, 't' | 'day'>, date: string) {
  const today = todayIso();
  return date === today ? t('Today') : date === addDays(today, -1) ? t('Yesterday') : `${t(weekdays[new Date(`${date}T12:00`).getDay()])}, ${day(date)}`;
}
