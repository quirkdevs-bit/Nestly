import { router } from 'expo-router';
import { useState } from 'react';

import { NumberEntry } from '@/components/keypad';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees } from '@/i18n/translate';

export default function ExpenseAmountScreen() {
  const { t } = useLanguage();
  const [amount, setAmount] = useState('');
  const [problem, setProblem] = useState('');
  const next = () => (Number(amount) ? router.push({ pathname: '/expense-kind', params: { amount: String(Number(amount)) } }) : setProblem(t('Please write the amount.')));
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t('Next')} onPress={next} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('How much was paid?')}</Heading>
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
