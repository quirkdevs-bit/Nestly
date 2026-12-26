import { useState } from 'react';
import { View } from 'react-native';

import { readLabelDate } from '@/data/safety';
import { useLanguage } from '@/i18n/language';
import { addDays, todayIso, type Phrase } from '@/i18n/translate';
import { colors, fonts } from '@/theme';
import { NumberEntry } from './keypad';
import { BackButton, Body, Button, Choice, Footer, Heading, Problem, Screen } from './ui';

/** "When was it paid?": today, yesterday, or a day typed in. Days that can't be right are not offered. */
export function DayEntry({ allowed, wrong, onDay, onBack }: { allowed: (date: string) => boolean; wrong: Phrase; onDay: (date: string) => void; onBack: () => void }) {
  const { t, day } = useLanguage();
  const [digits, setDigits] = useState<string | null>(null); // Set once they choose another day.
  const [problem, setProblem] = useState('');
  const today = todayIso();
  const yesterday = addDays(today, -1);
  if (digits === null) {
    return (
      <Screen>
        <BackButton onPress={onBack} />
        <Heading>{t('When was it paid?')}</Heading>
        <View style={{ gap: 14 }}>
          <Choice label={t('Today')} onPress={() => onDay(today)} />
          {allowed(yesterday) && <Choice label={t('Yesterday')} onPress={() => onDay(yesterday)} />}
          {allowed(yesterday) && <Choice label={t('Another day')} onPress={() => setDigits('')} />}
        </View>
      </Screen>
    );
  }

  const paidOn = readLabelDate(digits);
  const next = () => {
    if (!paidOn) return setProblem(t('Write the day, month and year, 8 digits in all.'));
    if (!allowed(paidOn)) return setProblem(t(wrong));
    onDay(paidOn);
  };
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t('Next')} onPress={next} />
        </Footer>
      }>
      <BackButton onPress={() => setDigits(null)} />
      <Heading>{t('When was it paid?')}</Heading>
      <Body style={{ color: colors.ink, fontFamily: fonts.strong }}>
        {paidOn ? `${day(paidOn)} ${paidOn.slice(0, 4)}` : t('Day, month, year: {0}', today.split('-').reverse().join(' '))}
      </Body>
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
