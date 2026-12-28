import { router } from 'expo-router';
import { useState } from 'react';

import { BackButton, Button, Heading, Problem, Screen, TextField } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { useOnce } from '@/use-once';

export default function GuestNameScreen() {
  const { t } = useLanguage();
  const { makeGuest } = useSession();
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  const once = useOnce(); // A double tap must not make two codes.

  const make = once(async () => {
    if (busy) return;
    setBusy(true);
    const guest = await makeGuest(name.trim());
    setBusy(false);
    if (guest === 'many') return setProblem(t('Your home has made 20 codes today. You can make more tomorrow.'));
    if (guest === 'away') return setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
    // Leaves only home behind this, so Back can't return here and make another.
    router.dismissTo('/home');
    router.push({ pathname: '/guest-pass', params: { code: guest.code } });
  });
  const next = () => (name.trim() ? make() : setProblem(t('Write their name.')));

  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('What is your guest’s name?')}</Heading>
      <TextField
        label={t('Their name')}
        value={name}
        onChange={(text) => {
          setName(text);
          setProblem('');
        }}
        onDone={next}
      />
      {/* Not a fixed footer: the phone's keyboard would cover it. */}
      <Problem>{problem}</Problem>
      <Button label={t(busy ? 'Please wait' : 'Make a gate code')} onPress={next} />
    </Screen>
  );
}
