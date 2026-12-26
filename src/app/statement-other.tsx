import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { NumberEntry } from '@/components/keypad';
import { BackButton, Body, Button, Choice, Footer, Heading, Problem, Screen, TextField } from '@/components/ui';
import { isReady, nextMonth } from '@/data/statements';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';

/** Money the app does not know about, such as bank interest. Without it the balance would not match the bank. */
export default function StatementOtherScreen() {
  const { t, month: monthName } = useLanguage();
  const { extras } = useSession();
  const { month = '' } = useLocalSearchParams<{ month: string }>();
  const [step, setStep] = useState<'ask' | 'amount' | 'words'>('ask');
  const [amount, setAmount] = useState('');
  const [words, setWords] = useState('');
  const [problem, setProblem] = useState('');
  if (month !== nextMonth(extras) || !isReady(extras, todayIso())) return <Redirect href="/statements" />;

  const go = (to: typeof step) => {
    setProblem('');
    setStep(to);
  };
  if (step === 'ask') {
    return (
      <Screen>
        <BackButton onPress={goBack} />
        <Heading>{t('Did any other money come in during {0}?', monthName(month))}</Heading>
        <Body>{t('For example bank interest or hall charges. Maintenance is already counted.')}</Body>
        <View style={{ gap: 14 }}>
          <Choice label={t('No, nothing else')} onPress={() => router.push({ pathname: '/statement-check', params: { month } })} />
          <Choice label={t('Yes, there was more')} onPress={() => go('amount')} />
        </View>
      </Screen>
    );
  }
  if (step === 'amount') {
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{problem}</Problem>
            <Button label={t('Next')} onPress={() => (Number(amount) ? go('words') : setProblem(t('Please write the amount.')))} />
          </Footer>
        }>
        <BackButton onPress={() => go('ask')} />
        <Heading>{t('How much in all?')}</Heading>
        <Body>{Number(amount) ? formatRupees(Number(amount)) : t('Amount in rupees')}</Body>
        <NumberEntry
          value={amount}
          length={7}
          onChange={(next) => {
            setAmount(next);
            setProblem('');
          }}
        />
      </Screen>
    );
  }
  const next = () =>
    words.trim() ? router.push({ pathname: '/statement-check', params: { month, other: String(Number(amount)), words: words.trim() } }) : setProblem(t('Write where it came from.'));
  return (
    <Screen>
      <BackButton onPress={() => go('amount')} />
      <Heading>{t('Where did it come from?')}</Heading>
      <TextField
        label={t('In a few words')}
        value={words}
        onChange={(text) => {
          setWords(text);
          setProblem('');
        }}
        onDone={next}
      />
      <Problem>{problem}</Problem>
      <Button label={t('Next')} onPress={next} />
    </Screen>
  );
}
