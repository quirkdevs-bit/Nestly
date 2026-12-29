import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { NumberEntry } from '@/components/keypad';
import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { helperKinds } from '@/data/helpers';
import { looksLikeMobile } from '@/data/sample';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { useOnce } from '@/use-once';

export default function HelperPhoneScreen() {
  const { t } = useLanguage();
  const { helperWork } = useSession();
  const { name = '', ...params } = useLocalSearchParams<{ kind: string; name: string }>();
  const kind = helperKinds.find((k) => k === params.kind);
  const show = useMessage();
  const once = useOnce();
  const [phone, setPhone] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  if (!kind || !name) return <Redirect href="/helper-kind" />;

  const save = once(async () => {
    if (busy) return;
    setBusy(true);
    const saved = await helperWork.add({ name, phone, kind });
    setBusy(false);
    if (saved === 'taken') return setProblem(t('This number is already on your list.'));
    if (saved === 'many') return setProblem(t('Your list is full. Take someone off it first.'));
    if (saved === 'no') return setProblem(t('They told the guard that they do not work for your home. You can add them again after 7 days.'));
    if (saved === 'away') return setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
    show(t('Added. The guard asks {0} once, then lets them in.', name));
    // Leaves only home behind this, so Back can't return here and add them again.
    router.dismissTo('/home');
    router.push('/helpers');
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
          <Button label={t(busy ? 'Please wait' : 'Add them')} onPress={next} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('What is {0}’s phone number?', name)}</Heading>
      <Body>{t('Ask them first. The guard sees their name and your flat, not their number.')}</Body>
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
