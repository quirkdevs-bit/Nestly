import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useMessage } from '@/components/message';
import { StatementLines } from '@/components/statement-lines';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { isReady, lastDay } from '@/data/statements';
import type { StatementDraft } from '@/data/types';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { useOnce } from '@/use-once';

/** The figures are compared with the bank before anyone else sees them. */
export default function StatementCheckScreen() {
  const { t, day, month: monthName } = useLanguage();
  const { person, access, extras, nextStatement, shared } = useSession();
  const { month = '', other, words = '' } = useLocalSearchParams<{ month: string; other?: string; words?: string }>();
  const [step, setStep] = useState<'check' | 'differs' | 'done'>('check');
  /** The figures being published. They stay on the screen until the answer is known. */
  const [sending, setSending] = useState<StatementDraft | null>(null);
  const [problem, setProblem] = useState('');
  const show = useMessage();
  const once = useOnce();
  if (!person) return null;

  if (step === 'done') {
    return (
      <Screen footer={<Footer><Button label={t('Done')} onPress={once(() => router.dismissTo('/statements'))} /></Footer>}>
        <View style={{ height: 40 }} />
        <Heading style={{ fontSize: 40, lineHeight: 52 }}>{t('The statement for {0} is published', monthName(month))}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{t(extras.tenantsSeeAccounts ? 'Everyone can now see it in “Society accounts”.' : 'Owners can now see it in “Society accounts”.')}</Body>
      </Screen>
    );
  }

  const today = todayIso();
  const otherMoney = Number(other) > 0 && words ? { amount: Number(other), words } : null;
  const draft = sending ?? nextStatement(otherMoney);
  if (!draft || draft.month !== month || (!sending && !isReady(extras, today))) return <Redirect href="/statements" />;

  if (step === 'differs') {
    return (
      <Screen>
        <BackButton onPress={() => setStep('check')} />
        <Heading>{t('Do not publish it yet')}</Heading>
        <Body>{t('Something is missing or written wrongly. Look for these:')}</Body>
        <Button kind="other" label={t('An expense not added')} onPress={() => router.push('/expense-amount')} />
        <Button kind="other" label={t('An expense with a wrong amount')} onPress={() => router.push({ pathname: '/accounts', params: { month } })} />
        {access.payments && <Button kind="other" label={t('Payments still to check')} onPress={() => router.push('/check')} />}
        <Button kind="other" label={t('Other money that came in')} onPress={() => router.dismissTo({ pathname: '/statement-other', params: { month } })} />
      </Screen>
    );
  }
  const publish = once(async () => {
    if (sending) return;
    setSending(draft);
    setProblem('');
    const saved = await shared.publishStatement(draft);
    setSending(null);
    if (saved === 'saved') setStep('done');
    else if (saved === 'taken') show(t('Someone else has already published this statement.'));
    else setProblem(saved === 'changed' ? t('The figures have changed. Please compare them with the bank again.') : t('Nestly can’t be reached. Check the internet and try again.'));
  });
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t(sending ? 'Please wait' : 'Yes, publish it')} onPress={publish} />
          <Button kind="other" label={t('No, it is different')} onPress={() => !sending && setStep('differs')} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading style={{ fontSize: 28, lineHeight: 37 }}>{t('Does your bank show {0} at the end of {1}?', formatRupees(draft.closing), day(lastDay(month)))}</Heading>
      <Body>{t('Once published, it cannot be changed.')}</Body>
      <StatementLines statement={draft} />
    </Screen>
  );
}
