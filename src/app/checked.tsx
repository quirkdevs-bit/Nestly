import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { BankAmount } from '@/components/bank-amount';
import { useMessage } from '@/components/message';
import { NoAnswer } from '@/components/no-answer';
import { BackButton, Body, Button, Footer, Heading, ListRow, Problem, Screen } from '@/components/ui';
import type { CheckedPayment, CheckResult } from '@/data/types';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useLoaded } from '@/use-loaded';
import { useOnce } from '@/use-once';

/** Payments answered lately, to put a wrong answer right once Undo is gone. The server keeps both answers. */
export default function CheckedScreen() {
  const { t, when } = useLanguage();
  const { shared } = useSession();
  const { loaded, again } = useLoaded(shared.checkedPayments);
  const [chosen, setChosen] = useState<CheckedPayment | null>(null);
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const show = useMessage();
  const once = useOnce();

  if (chosen) {
    const { id, flat, paidBy, amount, reportedAt, checkedBy, waiting } = chosen;
    const found = chosen.result === 'found';
    const back = () => {
      if (busy) return;
      setProblem('');
      setChosen(null);
    };
    /** What went wrong, or nothing. */
    const send = async (to: CheckResult | number) => {
      const saved = await shared.correctCheck(id, to, chosen.result);
      if (saved === 'away') return t('Nestly can’t be reached. Check the internet and try again.');
      if (saved === 'paid_back') return t('This money was already paid back to them, so the answer can’t be changed.');
      show(saved === 'taken' ? t('Someone else has already answered this one.') : typeof to === 'number' ? t('{0} will get a receipt for {1}.', flat, formatRupees(to)) : found ? t('We will ask {0} to check.', flat) : t('{0} will get a receipt.', flat));
      setWriting(false);
      setChosen(null);
    };
    const correct = once(async () => {
      if (busy) return;
      setBusy(true);
      setProblem('');
      const wrong = await send(found ? 'missing' : 'found');
      setBusy(false);
      if (wrong) setProblem(wrong);
    });
    if (writing) return <BankAmount from={t('From {0}, {1}', flat, paidBy)} said={amount} onBack={() => setWriting(false)} onAmount={send} />;
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{problem}</Problem>
            {waiting ? (
              <Button label={t('Check now')} onPress={() => router.push('/check')} />
            ) : (
              <>
                <Button label={t('No, the answer was right')} onPress={back} />
                <Button kind="other" label={t(busy ? 'Please wait' : found ? 'Yes, it was not in the bank' : 'Yes, it is in the bank')} onPress={correct} />
                <Button kind="other" label={t('It was a different amount')} onPress={once(() => !busy && setWriting(true))} />
              </>
            )}
          </Footer>
        }>
        <BackButton onPress={back} />
        <Heading>{t(waiting ? 'Checked payments' : 'Was this answer wrong?')}</Heading>
        <Heading role="none" style={{ fontSize: 60, lineHeight: 76 }}>{formatRupees(amount)}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{`${t('From {0}, {1}', flat, paidBy)}\n${when(reportedAt)}`}</Body>
        <Body style={{ fontFamily: fonts.strong, color: colors.ink }}>{`${t(found ? 'Found in the bank' : 'Not found in the bank')}\n${t('Answered by {0}', checkedBy)}`}</Body>
        <Body>
          {waiting
            ? t('{0} has sent a newer payment. Check that one first.', flat)
            : found
              ? t('If it was wrong, {0} will owe this money again and we will ask them to look. The receipt will no longer count.', flat)
              : t('If it was wrong, {0} will get a receipt and owe this much less.', flat)}
        </Body>
      </Screen>
    );
  }

  if (loaded === 'away') return <NoAnswer onTryAgain={again} />;
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Checked payments')}</Heading>
      <Body>{t(!loaded ? 'Please wait' : loaded.length ? 'If an answer was wrong, open it and put it right.' : 'No payment was checked in the last 60 days.')}</Body>
      <View>
        {loaded?.map((payment) => (
          <ListRow
            key={payment.id}
            label={`${payment.flat}, ${formatRupees(payment.amount)}`}
            note={t(payment.result === 'found' ? 'Found in the bank' : 'Not found in the bank')}
            onPress={once(() => setChosen(payment))}
          />
        ))}
      </View>
    </Screen>
  );
}
