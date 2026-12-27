import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { NumberEntry } from '@/components/keypad';
import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { looksLikeMobile } from '@/data/sample';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { useOnce } from '@/use-once';

export default function EmergencyPhoneScreen() {
  const { t } = useLanguage();
  const { setContact } = useSession();
  const { name = '' } = useLocalSearchParams<{ name: string }>();
  const show = useMessage();
  const once = useOnce();
  const [phone, setPhone] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  if (!name) return <Redirect href="/emergency-name" />;

  const save = once(async () => {
    if (busy) return;
    setBusy(true);
    const saved = await setContact({ name, phone });
    setBusy(false);
    if (!saved) return setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
    show(t('{0} is now under Emergency.', name));
    router.dismissTo('/home');
    router.push('/emergency');
  });
  const next = () => {
    if (phone.length !== 10) setProblem(t('The phone number needs 10 digits.'));
    else if (!looksLikeMobile(phone)) setProblem(t('This number is not right.'));
    else save();
  };
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t(busy ? 'Please wait' : 'Save')} onPress={next} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('What is {0}’s phone number?', name)}</Heading>
      <Body>{t('Ask them first. Only you can see this.')}</Body>
      <NumberEntry
        value={phone}
        length={10}
        group={5}
        onChange={(value) => {
          setPhone(value);
          setProblem('');
        }}
      />
    </Screen>
  );
}
