import { router } from 'expo-router';
import { useState } from 'react';

import { NumberEntry } from '@/components/keypad';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

export default function PhoneScreen() {
  const { t } = useLanguage();
  const { askForCode, online } = useSession();
  const [phone, setPhone] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (busy) return;
    if (phone.length !== 10) return setProblem(t('The phone number needs 10 digits.'));
    setBusy(true);
    const { result, call } = await askForCode(phone);
    setBusy(false);
    if (result === 'sent') router.push({ pathname: '/code', params: { phone } });
    else if (result === 'wait') setProblem(t('Please wait a minute, then try again.'));
    else if (result === 'away') setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
    else setProblem(call ? t('This number is not on the society’s list. Please call {0}.', call) : t('This number is not on the society’s list. Please tell your committee.'));
  };

  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t(busy ? 'Please wait' : 'Send me a code')} onPress={send} />
        </Footer>
      }>
      <BackButton onPress={() => router.dismissTo('/')} />
      <Heading>{t('What is your phone number?')}</Heading>
      <Body>{t('Use the number you gave to the society.')}</Body>
      <NumberEntry
        value={phone}
        length={10}
        group={5}
        onChange={(next) => {
          setPhone(next);
          setProblem('');
        }}
      />
      {!online && <Body style={{ fontSize: 16, lineHeight: 23 }}>{t('Samples: 9800000001 resident, 9800000002 committee, 9800000003 gate phone, 9800000004 new society.')}</Body>}
    </Screen>
  );
}
