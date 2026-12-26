import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { DayEntry } from '@/components/day-entry';
import { canBePaidOn } from '@/data/expenses';
import { goBack } from '@/go-back';
import { todayIso } from '@/i18n/translate';

export default function ExpenseDayScreen() {
  const { amount, kind, words = '' } = useLocalSearchParams<{ amount?: string; kind?: string; words?: string }>();
  if (!Number(amount) || !kind) return <Redirect href="/expense-amount" />;
  return (
    <DayEntry
      allowed={(date) => canBePaidOn(date, todayIso())}
      wrong="Write a day in this month or the two before it, up to today."
      onBack={goBack}
      onDay={(paidOn) => router.push({ pathname: '/expense-bill', params: { amount, kind, words, paidOn } })}
    />
  );
}
