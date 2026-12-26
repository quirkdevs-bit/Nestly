import { router } from 'expo-router';
import { useState } from 'react';

import { NumberEntry } from '@/components/keypad';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { useOnce } from '@/use-once';

const refusals = {
  wrong: 'This code is not right.',
  old: 'This code was for another day.',
  used: 'This code was already used.',
  locked: 'Too many wrong codes. Please wait 5 minutes.',
  away: 'Nestly can’t be reached. Check the internet and try again.',
} as const;

export default function GuestCodeScreen() {
  const { t } = useLanguage();
  const { guard, gateWork, online } = useSession();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState('');
  const once = useOnce();
  if (!guard) return null;

  const check = once(async () => {
    const result = await gateWork.takeCode(code);
    if (typeof result === 'string') return setProblem(t(refusals[result]));
    router.dismissTo('/gate');
    router.push({ pathname: '/visit-answer', params: { id: result.id } });
  });

  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t('Check the code')} onPress={check} />
        </Footer>
      }>
      <BackButton onPress={() => router.dismissTo('/gate')} />
      <Heading>{t('What is the code?')}</Heading>
      <NumberEntry
        value={code}
        length={6}
        group={3}
        onChange={(next) => {
          setCode(next);
          setProblem('');
        }}
      />
      {!online && <Body style={{ fontSize: 18, lineHeight: 26 }}>{t('To try it here, use 482913.')}</Body>}
    </Screen>
  );
}
