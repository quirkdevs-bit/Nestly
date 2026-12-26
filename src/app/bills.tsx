import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Amounts } from '@/components/amounts';
import { NumberEntry } from '@/components/keypad';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { dueBy, nextBills } from '@/data/bills';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { useOnce } from '@/use-once';

/** One month's bills: look at the amounts, then send them all with one button. */
export default function BillsScreen() {
  const { t, day, month: monthName } = useLanguage();
  const { billing, shared } = useSession();
  const [amount, setAmount] = useState<string | null>(null); // Set while the monthly amount is being changed.
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null); // The month, on the page that says they are sent.
  const [sending, setSending] = useState<string | null>(null); // It stays on the screen until the answer is known.
  const once = useOnce(); // A double tap on Send must not close the page that says they are sent.
  if (!billing) return <Redirect href="/committee" />;

  if (sent) {
    return (
      <Screen footer={<Footer><Button label={t('Done')} onPress={once(() => router.dismissTo('/committee'))} /></Footer>}>
        <View style={{ height: 40 }} />
        <Heading style={{ fontSize: 40, lineHeight: 52 }}>{t('{0} bills are sent', monthName(sent))}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('Every flat can now see its own bill. Nobody will be billed twice.')}</Body>
      </Screen>
    );
  }

  const { monthlyAmount, flats, last, earlier } = billing;
  const next = nextBills(last, todayIso());
  const month = sending ?? next.month;
  const away = t('Nestly can’t be reached. Check the internet and try again.');

  if (!sending && !next.ready) {
    return (
      <Screen>
        <BackButton onPress={goBack} />
        <Heading>{t('Monthly bills')}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('{0} bills are sent', monthName(last!))}</Body>
        <Body>{t('You can send the {0} bills from {1}.', monthName(month), day(next.from))}</Body>
      </Screen>
    );
  }

  if (amount !== null) {
    const use = async () => {
      if (busy) return;
      if (!Number(amount)) return setProblem(t('Please write the amount.'));
      setBusy(true);
      setProblem('');
      const saved = await shared.setMonthlyAmount(Number(amount));
      setBusy(false);
      if (saved) setAmount(null);
      else setProblem(away);
    };
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{problem}</Problem>
            <Button label={t(busy ? 'Please wait' : 'Use this amount')} onPress={use} />
          </Footer>
        }>
        <BackButton
          onPress={() => {
            if (busy) return;
            setProblem('');
            setAmount(null);
          }}
        />
        <Heading>{t('How much should each flat pay?')}</Heading>
        <Body>{t('Amount in rupees')}</Body>
        <NumberEntry
          value={amount}
          length={6}
          onChange={(value) => {
            setAmount(value);
            setProblem('');
          }}
        />
      </Screen>
    );
  }

  const send = once(async () => {
    if (sending) return;
    setSending(month);
    setProblem('');
    const saved = await shared.sendBills(month, monthlyAmount);
    setSending(null);
    if (saved === 'sent') setSent(month);
    else setProblem(saved === 'changed' ? t('The amount has changed. Please look at it again.') : away);
  });
  const maintenance = monthlyAmount * flats;
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button big label={sending ? t('Please wait') : t('Send {0} bills', flats)} onPress={send} />
          <Button
            kind="other"
            label={t('Change the amount')}
            onPress={() => {
              if (sending) return;
              setProblem('');
              setAmount('');
            }}
          />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('{0} bills', monthName(month))}</Heading>
      <Heading role="none" style={{ fontSize: 60, lineHeight: 76 }}>{formatRupees(monthlyAmount)}</Heading>
      <Body>{t('for each of {0} flats', flats)}</Body>
      {earlier > 0 && <Amounts parts={[{ label: t('Maintenance'), amount: maintenance }, { label: t('Earlier dues'), amount: earlier }]} />}
      <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('{0} in all. To be paid by {1}.', formatRupees(maintenance + earlier), day(dueBy(month)))}</Body>
      <Body>{t('Once sent, the bills cannot be changed.')}</Body>
    </Screen>
  );
}
