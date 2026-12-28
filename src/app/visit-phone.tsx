import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { NumberEntry } from '@/components/keypad';
import { BackButton, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { useOnce } from '@/use-once';

export default function VisitPhoneScreen() {
  const { t } = useLanguage();
  const { guard, draft, gateWork } = useSession();
  const [entry] = useState(gateWork.newEntry);
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState('');
  const [problem, setProblem] = useState('');
  const once = useOnce(); // A double tap must not ask the flat twice.
  const { flat, reason, company, plate, name } = draft;
  if (!guard || !flat || !reason || !name) return <Redirect href="/gate" />;

  const send = once(async () => {
    if (busy) return;
    setBusy(true);
    const id = await gateWork.askFlat(entry, { flat, reason, company, plate, name, phone });
    setBusy(false);
    if (!id) return setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
    // Leaves only the gate behind this, so Back can't return to the questions and ask again.
    router.dismissTo('/gate');
    router.push({ pathname: '/visit-answer', params: { id } });
  });
  const ask = () => (phone.length === 10 ? send() : setProblem(t('The phone number needs 10 digits.')));

  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={busy ? t('Please wait') : t('Ask {0}', flat)} onPress={ask} />
        </Footer>
      }>
      <BackButton onPress={() => router.dismissTo('/visit-name')} />
      <Heading>{t('What is {0}’s phone number?', name)}</Heading>
      <NumberEntry
        value={phone}
        length={10}
        group={5}
        onChange={(next) => {
          setPhone(next);
          setProblem('');
        }}
      />
    </Screen>
  );
}
