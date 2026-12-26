import { Redirect } from 'expo-router';
import { useState } from 'react';

import { NumberEntry } from '@/components/keypad';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { firstDay } from '@/data/statements';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { useOnce } from '@/use-once';

export default function StatementOpeningScreen() {
  const { t, day } = useLanguage();
  const { person, extras, shared } = useSession();
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const once = useOnce();
  const { opening, statements } = extras.books;
  if (!person || statements.length) return <Redirect href="/statements" />;

  const today = todayIso();
  const save = once(async () => {
    if (busy) return;
    if (!amount) return setProblem(t('Please write the amount.'));
    setBusy(true);
    setProblem('');
    const saved = await shared.writeOpening(Number(amount));
    setBusy(false);
    if (saved === 'saved') goBack();
    else if (saved === 'away') setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
  });
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t(busy ? 'Please wait' : 'Save')} onPress={save} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading style={{ fontSize: 28, lineHeight: 37 }}>{t('How much was in the bank at the start of {0}?', day(firstDay(opening?.month ?? today.slice(0, 7))))}</Heading>
      <Body>{amount ? formatRupees(Number(amount)) : t('Copy it from the bank’s own statement.')}</Body>
      <NumberEntry
        value={amount}
        length={8}
        onChange={(next) => {
          setAmount(next);
          setProblem('');
        }}
      />
    </Screen>
  );
}
