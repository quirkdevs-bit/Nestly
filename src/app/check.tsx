import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BankAmount } from '@/components/bank-amount';
import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Screen, UndoBar } from '@/components/ui';
import { applyChecks } from '@/data/summary';
import type { CheckResult, PaymentToCheck } from '@/data/types';
import { useLanguage } from '@/i18n/language';
import { formatRupees } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useOnce } from '@/use-once';

export default function CheckScreen() {
  const { t, when } = useLanguage();
  const { committee: saved, checks, setCheck, finishChecking } = useSession();
  const show = useMessage();
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState<PaymentToCheck | null>(null); // While another amount is being written.
  const [skipped, setSkipped] = useState<string[]>([]);
  const [last, setLast] = useState<{ payment: PaymentToCheck; result: CheckResult | number } | null>(null);
  const once = useOnce(); // The next payment looks much like the last.
  useEffect(() => finishChecking, [finishChecking]);
  if (!saved) return null;

  const { paymentsToCheck, owing } = applyChecks(saved, checks);
  // Skipped ones come round again after the rest.
  const queue = [...paymentsToCheck].sort((a, b) => skipped.indexOf(a.id) - skipped.indexOf(b.id));
  const payment = writing ?? queue[0];
  const leave = () => router.dismissTo('/committee');

  /** True when it was saved. Otherwise says why not. */
  const save = async (id: string, result: CheckResult | number | null) => {
    setBusy(true);
    const saved = await setCheck(id, result);
    setBusy(false);
    if (saved === 'taken') show(t('Someone else has already answered this one.'));
    if (saved === 'late') show(t('It is too late to undo this.'));
    if (saved === 'away') show(t('Nestly can’t be reached. Check the internet and try again.'));
    return saved;
  };
  // The receipt goes out only once Undo is gone: at the next answer, or on leaving this screen.
  const answer = (result: CheckResult) =>
    once(async () => {
      if (busy) return;
      if ((await save(payment.id, result)) === 'saved') setLast({ payment, result });
    });
  const skip = once(() => {
    if (queue.length === 1) leave();
    else setSkipped((ids) => [...ids.filter((id) => id !== payment.id), payment.id]);
  });
  const other = async (amount: number) => {
    const saved = await setCheck(payment.id, amount);
    if (saved === 'away') return t('Nestly can’t be reached. Check the internet and try again.');
    if (saved === 'taken') show(t('Someone else has already answered this one.'));
    else setLast({ payment, result: amount });
    setWriting(null);
  };
  const undo = async () => {
    if (!last || busy) return;
    const saved = await save(last.payment.id, null);
    if (saved === 'away') return;
    setSkipped((ids) => ids.filter((id) => id !== last.payment.id));
    setLast(null);
  };

  const undoBar = last && (
    <UndoBar
      text={typeof last.result === 'number' ? t('{0} will get a receipt for {1}.', last.payment.flat, formatRupees(last.result)) : last.result === 'found' ? t('{0} will get a receipt.', last.payment.flat) : t('We will ask {0} to check.', last.payment.flat)}
      onUndo={undo}
    />
  );

  if (!payment) {
    return (
      <Screen footer={<Footer><Button label={t('Done')} onPress={leave} /></Footer>}>
        {undoBar}
        <View style={{ height: 40 }} />
        <Heading style={{ fontSize: 40, lineHeight: 52 }}>{t('Every payment is checked')}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('New ones will appear here.')}</Body>
      </Screen>
    );
  }

  const owed = owing.find((o) => o.flat === payment.flat)?.amount ?? 0;
  const left = owed - payment.amount;
  if (writing) return <BankAmount from={t('From {0}, {1}', payment.flat, payment.paidBy)} said={payment.amount} owed={owed} onBack={() => setWriting(null)} onAmount={other} />;
  return (
    <Screen key={payment.id /* Starts each payment at the top. */}>
      <BackButton label={t('Stop for now')} onPress={leave} />
      {undoBar}
      <Body>{queue.length === 1 ? t('1 payment to check') : t('{0} payments to check', queue.length)}</Body>
      <Heading>{t('Is this in the bank account?')}</Heading>
      <Heading role="none" style={{ fontSize: 60, lineHeight: 76 }}>{formatRupees(payment.amount)}</Heading>
      <Body style={styles.who}>
        {t('From {0}, {1}', payment.flat, payment.paidBy)}
        {'\n'}
        {when(payment.reportedAt)}
      </Body>
      {payment.why && <Body>{payment.why === 'unsure' ? t('They are not sure it went through.') : t('Not found before. They asked us to look again.')}</Body>}
      {left > 0 && <Body>{t('Part payment. {0} will stay due.', formatRupees(left))}</Body>}
      <View style={styles.reference}>
        {payment.reference ? (
          <>
            <Body style={{ fontSize: 18, lineHeight: 26 }}>{t('Payment reference number')}</Body>
            <Body style={styles.digits}>{payment.reference}</Body>
          </>
        ) : (
          <Body>{t('No reference number was given. Look for the amount and the day.')}</Body>
        )}
      </View>
      {/* Not a fixed footer: on a small phone it would hide the flat and amount being confirmed. */}
      <View style={styles.answers}>
        <Button big label={t('Yes, it is there')} onPress={answer('found')} />
        <Button kind="other" label={t('Yes, but a different amount')} onPress={once(() => !busy && setWriting(payment))} />
        <Button kind="other" label={t('No, I cannot find it')} onPress={answer('missing')} />
        <Button kind="other" label={t('Skip this one')} onPress={skip} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  who: { fontSize: 22, lineHeight: 31, color: colors.ink },
  reference: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 14 },
  digits: { fontFamily: fonts.strong, fontSize: 27, lineHeight: 37, color: colors.ink },
  answers: { marginTop: 'auto', paddingTop: 8, gap: 14 },
});
