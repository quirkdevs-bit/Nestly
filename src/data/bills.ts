import { addMonths } from '@/i18n/translate';

import { firstDay, lastDay } from './statements';

/** Bills can go out from this day of the month before, so that nobody sends them far too early. */
const FROM_DAY = 20;

/** The month to bill next, and the first day it can be done. `last` is the newest month already billed. */
export function nextBills(last: string | null, today: string) {
  const now = today.slice(0, 7);
  const early = Number(today.slice(8)) >= FROM_DAY;
  const month = last ? (last < now ? now : addMonths(last, 1)) : early ? addMonths(now, 1) : now;
  const from = month <= now ? firstDay(month) : `${addMonths(month, -1)}-${FROM_DAY}`;
  return { month, from, ready: today >= from };
}

/** Bills are due by the end of their month. */
export const dueBy = lastDay;
