import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { NumberEntry } from '@/components/keypad';
import { BackButton, Body, Button, Choice, Footer, Heading, Problem, Screen } from '@/components/ui';
import { canLeaveOn, monthEnds } from '@/data/moving';
import { readLabelDate } from '@/data/safety';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { addDays, todayIso } from '@/i18n/translate';
import { colors, fonts } from '@/theme';
import { useOnce } from '@/use-once';

/** The last day: today, the end of a month, or a day typed in. */
export default function MovingDayScreen() {
  const { t, day } = useLanguage();
  const { who } = useLocalSearchParams<{ who?: string }>();
  const [digits, setDigits] = useState<string | null>(null); // Set once they choose another day.
  const [problem, setProblem] = useState('');
  const once = useOnce();
  if (who !== 'me' && who !== 'all') return <Redirect href="/moving-who" />;

  const today = todayIso();
  const title = t(who === 'all' ? 'Which is your home’s last day here?' : 'Which is your last day here?');
  const choose = (on: string) => router.push({ pathname: '/moving-pay', params: { who, on } });
  if (digits === null) {
    return (
      <Screen>
        <BackButton onPress={goBack} />
        <Heading>{title}</Heading>
        <View style={{ gap: 14 }}>
          <Choice label={t('Today')} onPress={once(() => choose(today))} />
          {monthEnds(today).map((date) => (
            <Choice key={date} label={day(date)} onPress={once(() => choose(date))} />
          ))}
          <Choice label={t('Another day')} onPress={once(() => setDigits(''))} />
        </View>
      </Screen>
    );
  }
  const on = readLabelDate(digits);
  const next = once(() => {
    if (!on) return setProblem(t('Write the day, month and year, 8 digits in all.'));
    if (!canLeaveOn(on, today)) return setProblem(t('Write a day from today to six months from now.'));
    choose(on);
  });
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t('Next')} onPress={next} />
        </Footer>
      }>
      <BackButton onPress={() => setDigits(null)} />
      <Heading>{title}</Heading>
      <Body style={{ color: colors.ink, fontFamily: fonts.strong }}>{on ? `${day(on)} ${on.slice(0, 4)}` : t('Day, month, year: {0}', addDays(today, 14).split('-').reverse().join(' '))}</Body>
      <NumberEntry
        value={digits}
        length={8}
        group={[2, 4]}
        onChange={(value) => {
          setDigits(value);
          setProblem('');
        }}
      />
    </Screen>
  );
}
