import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { canConfirmUpi } from '@/data/setup';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';

export default function UpiCheckScreen() {
  const { t } = useLanguage();
  const { person, setup, setupWork } = useSession();
  const show = useMessage();
  const [problem, setProblem] = useState('');
  const [sending, setSending] = useState<typeof setup.upi>(null); // It stays on the screen until the answer is known.
  const upi = sending ?? setup.upi;
  if (!person || !upi || (!sending && !canConfirmUpi(setup, person))) return <Redirect href="/committee" />;

  const writer = setup.people.find((p) => p.id === upi.enteredBy)?.name ?? '';
  const answer = (right: boolean) => async () => {
    if (sending) return;
    setSending(upi);
    setProblem('');
    const saved = await setupWork.answerUpi(right);
    if (saved === 'away') {
      setSending(null);
      return setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
    }
    if (saved === 'taken') show(t('Someone else has already answered this one.'));
    router.dismissTo('/committee');
  };
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button big label={t(sending ? 'Please wait' : 'Yes, it is right')} onPress={answer(true)} />
          <Button kind="other" label={t('No, it is wrong')} onPress={answer(false)} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('Is this the society’s UPI ID?')}</Heading>
      <Body style={{ fontFamily: fonts.strong, fontSize: 30, lineHeight: 42, color: colors.ink }}>{upi.id}</Body>
      <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('{0} wrote it. Compare it with the bank’s own papers, not with a message.', writer)}</Body>
    </Screen>
  );
}
