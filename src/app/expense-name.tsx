import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { BackButton, Button, Heading, Problem, Screen, TextField } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';

/** Only for "Something else", which says nothing to residents by itself. */
export default function ExpenseNameScreen() {
  const { t } = useLanguage();
  const { amount, kind } = useLocalSearchParams<{ amount?: string; kind?: string }>();
  const [words, setWords] = useState('');
  const [problem, setProblem] = useState('');
  if (!Number(amount) || !kind) return <Redirect href="/expense-amount" />;
  const next = () => (words.trim() ? router.push({ pathname: '/expense-day', params: { amount, kind, words: words.trim() } }) : setProblem(t('Write what it was for.')));
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('What was it for?')}</Heading>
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
