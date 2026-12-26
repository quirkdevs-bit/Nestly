import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { NumberEntry } from '@/components/keypad';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

export default function CodeScreen() {
  const { t } = useLanguage();
  const { enterCode, online } = useSession();
  const { phone = '' } = useLocalSearchParams<{ phone: string }>();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const enter = async () => {
    if (busy) return;
    setBusy(true);
    // The layout opens the right home as soon as the session changes.
    const result = await enterCode(phone, code);
    setBusy(false);
    if (result === 'wrong') setProblem(t('This code is not right.'));
    else if (result === 'wait') setProblem(t('Please wait a minute, then try again.'));
    else if (result === 'closed') setProblem(t('Nestly is not open for this number yet. Please ask your committee.'));
    else if (result === 'away') setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
  };

  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t(busy ? 'Please wait' : 'Sign in')} onPress={enter} />
        </Footer>
      }>
      <BackButton onPress={() => router.dismissTo('/phone')} />
      <Heading>{t('Write the code we sent you')}</Heading>
      <Body>{t('It came in a message to {0}.', `${phone.slice(0, 5)} ${phone.slice(5)}`)}</Body>
      <NumberEntry
        value={code}
        length={6}
        onChange={(next) => {
          setCode(next);
          setProblem('');
        }}
      />
      {!online && <Body style={{ fontSize: 17, lineHeight: 25 }}>{t('To try it here, use 123456.')}</Body>}
    </Screen>
  );
}
