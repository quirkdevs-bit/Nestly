import { Redirect } from 'expo-router';
import { useState } from 'react';

import { BackButton, Body, Button, Heading, Problem, Screen, TextField } from '@/components/ui';
import { looksLikeUpi } from '@/data/setup';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

export default function UpiScreen() {
  const { t } = useLanguage();
  const { person, access, setup, setupWork } = useSession();
  const [id, setId] = useState(setup.upi?.id ?? '');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  // Once the society is open, a waiting UPI ID is confirmed or refused, never quietly replaced.
  if (!person || (access.starting && setup.upi && !busy)) return <Redirect href="/committee" />;

  const use = async () => {
    if (busy) return;
    if (!looksLikeUpi(id.trim())) return setProblem(t('This UPI ID does not look right.'));
    setBusy(true);
    setProblem('');
    if (await setupWork.writeUpi(id.trim())) return goBack();
    setBusy(false);
    setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
  };

  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Where should residents pay?')}</Heading>
      <Body>{t('Write the society’s UPI ID. Money goes straight to its bank account, never through Nestly.')}</Body>
      <TextField
        kind="address"
        label={t('UPI ID')}
        value={id}
        onChange={(text) => {
          setId(text);
          setProblem('');
        }}
        onDone={use}
      />
      {/* Not a fixed footer: the phone's keyboard would cover it. */}
      <Problem>{problem}</Problem>
      <Button label={t(busy ? 'Please wait' : 'Use this UPI ID')} onPress={use} />
      <Body>{t('Another committee member will check it before the first bill.')}</Body>
    </Screen>
  );
}
