import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { NumberEntry } from '@/components/keypad';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { useLanguage } from '@/i18n/language';
import { colors, fonts } from '@/theme';
import { useSession } from '@/session';

export default function PinScreen() {
  const { t } = useLanguage();
  const { gate, gateWork, online } = useSession();
  const { guardId = '' } = useLocalSearchParams<{ guardId: string }>();
  const [pin, setPin] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const guard = gate?.guards.find((g) => g.id === guardId);

  if (gate && !guard) return <Redirect href="/duty" />; // The committee took them off the list.

  const start = async () => {
    if (busy) return;
    setBusy(true);
    const result = await gateWork.startShift(guardId, pin);
    setBusy(false);
    if (result === 'wrong') setProblem(t('This number is not right.'));
    if (result === 'locked') setProblem(t('Too many wrong numbers. Please wait 15 minutes.'));
    if (result === 'away') setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
  };

  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t(busy ? 'Please wait' : 'Start my shift')} onPress={start} />
        </Footer>
      }>
      <BackButton onPress={() => router.dismissTo('/duty')} />
      <Body style={{ color: colors.ink, fontFamily: fonts.strong, fontSize: 22 }}>{guard?.name}</Body>
      <Heading>{t('Your secret number')}</Heading>
      <NumberEntry
        hidden
        value={pin}
        length={4}
        onChange={(next) => {
          setPin(next);
          setProblem('');
        }}
      />
      {!online && <Body style={{ fontSize: 17, lineHeight: 25 }}>{t('To try it here, use 1234.')}</Body>}
    </Screen>
  );
}
