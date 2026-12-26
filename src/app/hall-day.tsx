import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { BackButton, Body, Choice, Heading, Screen } from '@/components/ui';
import { canAskFor, hallMonths, isFull } from '@/data/hall';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const two = (n: number) => String(n).padStart(2, '0');

export default function HallDayScreen() {
  const { t, day, month: monthName } = useLanguage();
  const { extras } = useSession();
  const today = todayIso();
  const [month, setMonth] = useState(today.slice(0, 7));
  if (!extras.hall.on) return <Redirect href="/home" />;

  const [year, number] = month.split('-').map(Number);
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const before = (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7; // Weeks start on Monday.
  const cells = [...Array<null>(before).fill(null), ...Array.from({ length }, (_, i) => i + 1)];

  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Which day?')}</Heading>
      <View style={styles.months}>
        {hallMonths(today).map((m) => (
          <Choice key={m} small label={monthName(m)} chosen={m === month} style={styles.month} onPress={() => setMonth(m)} />
        ))}
      </View>
      <View style={styles.week}>
        {weekdays.map((w) => <Text key={w} style={[styles.cell, styles.weekday]}>{t(w)}</Text>)}
        {cells.map((d, i) => {
          if (!d) return <View key={`b${i}`} style={styles.cell} />;
          const date = `${month}-${two(d)}`;
          const full = isFull(extras, date);
          const off = full || !canAskFor(date, today);
          return (
            <Pressable
              key={date}
              role="button"
              aria-label={full ? `${day(date)}, ${t('Taken')}` : day(date)}
              aria-disabled={off}
              disabled={off}
              onPress={() => router.push({ pathname: '/hall-time', params: { date } })}
              style={({ pressed }) => [styles.cell, !off && styles.free, pressed && { backgroundColor: colors.lamp }]}>
              <Text style={[styles.day, off && styles.off, full && styles.full]}>{d}</Text>
            </Pressable>
          );
        })}
      </View>
      <Body>{t('Tap a day in a white box. Crossed-out days are taken.')}</Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  months: { flexDirection: 'row', gap: 8 },
  month: { flex: 1, minHeight: 60, paddingHorizontal: 4 },
  week: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  cell: { width: `${100 / 7}%`, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  weekday: { minHeight: 28, textAlign: 'center', fontFamily: fonts.medium, fontSize: 16, lineHeight: 24, color: colors.muted },
  free: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border, borderRadius: 12 },
  day: { fontFamily: fonts.strong, fontSize: 21, lineHeight: 29, color: colors.ink },
  off: { fontFamily: fonts.body, color: colors.border },
  full: { textDecorationLine: 'line-through' },
});
