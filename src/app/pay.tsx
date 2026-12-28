import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Amounts } from '@/components/amounts';
import { useMessage } from '@/components/message';
import { BackButton, Body, Button, CallBar, Footer, Heading, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees } from '@/i18n/translate';
import { useSession } from '@/session';
import { useCall } from '@/use-call';
import { useOnce } from '@/use-once';
import { useWhatsApp } from '@/use-whatsapp';

export default function PayScreen() {
  const { t, day, month } = useLanguage();
  const { person, payment, setPayment, home, receipt, societyName } = useSession();
  const show = useMessage();
  const whatsApp = useWhatsApp();
  const call = useCall();
  const once = useOnce();
  const { already } = useLocalSearchParams<{ already?: string }>(); // From home's "I have already paid".
  const [claiming, setClaiming] = useState(!!already);
  const [justAnswered, setJustAnswered] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!person || !home) return null;

  const { due, secretaryName } = home;
  const goHome = () => router.dismissTo('/home');
  const seeReceipt = receipt && <Button kind="other" label={t('See my last receipt')} onPress={() => router.push('/receipt')} />;
  const help = <CallBar calls={[{ label: t('Need help? Call {0}', secretaryName), onPress: () => call('secretary') }]} />;
  const done = <Button label={t('Done')} onPress={goHome} />;

  const outcome = (title: string, detail: string, buttons: ReactNode) => (
    <Screen
      footer={
        <>
          <Footer>{buttons}</Footer>
          {help}
        </>
      }>
      <View style={{ height: 60 }} />
      <Heading style={{ fontSize: 40, lineHeight: 52 }}>{title}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31 }}>{detail}</Body>
    </Screen>
  );

  if (!due) {
    return outcome(t('You have nothing to pay'), t('Your next bill will come here.'), <>{done}{seeReceipt}</>);
  }

  const tell = async (next: 'paid' | 'unsure' | null) => {
    if (busy) return;
    setBusy(true);
    const saved = await setPayment(next);
    setBusy(false);
    if (saved) setClaiming(false);
    else show(t('Nestly can’t be reached. Check the internet and try again.'));
  };
  const answer = (next: 'paid' | 'unsure') => {
    setJustAnswered(true);
    tell(next);
  };

  if (payment === 'opened') {
    return outcome(
      t('Did the payment go through?'),
      `${t('Your payment app shows a tick when it does.')}\n\n${t('This is an early version, so no payment app opens and no money moves.')}`,
      <>
        <Button label={t('Yes, it did')} onPress={() => answer('paid')} />
        <Button kind="other" label={t('No, it did not')} onPress={() => tell(null)} />
        <Button kind="other" label={t('I am not sure')} onPress={() => answer('unsure')} />
      </>,
    );
  }

  if (payment === 'missing') {
    return outcome(
      t('We could not find your payment'),
      t('The committee looked in the bank account for {0}. Look at your bank’s messages. If the money left your account, do not pay again.', formatRupees(home.missing ?? due.amount)),
      <>
        <Button label={t('The money left. Look again')} onPress={() => answer('paid')} />
        <Button kind="other" label={t('No money left. I will pay')} onPress={() => tell(null)} />
      </>,
    );
  }

  if (payment) {
    if (!justAnswered) {
      return outcome(
        t('{0} is being checked', month(due.month)),
        t('Please do not pay again. The treasurer is looking in the bank account. Your receipt will come here.'),
        <>{done}{seeReceipt}</>,
      );
    }
    return payment === 'paid'
      ? outcome(t('Thank you, {0}', person.name), t('The treasurer will check it with the bank. Your receipt will come here. There is nothing more to do.'), done)
      : outcome(t('That is all right'), t('Please do not pay again yet. The treasurer will look in the bank account and tell you.'), done);
  }

  // A wrong tap here would hide "Pay" until the committee has looked, so it is asked once more.
  if (claiming) {
    return outcome(
      t('Have you already paid {0}?', formatRupees(due.amount)),
      t('Say yes only if the money has left your bank account. The treasurer will look for it. If you paid a different amount, say yes too.'),
      <>
        <Button label={t(busy ? 'Please wait' : 'Yes, I have paid')} onPress={once(() => answer('paid'))} />
        <Button kind="other" label={t('No, not yet')} onPress={once(() => (already ? goHome() : setClaiming(false)))} />
        <Button kind="other" label={t('I am not sure')} onPress={once(() => answer('unsure'))} />
      </>,
    );
  }

  // The society's UPI link opens here once there is a real UPI ID to pay.
  const pay = () => setPayment('opened');
  const askFamily = () =>
    whatsApp(t('WhatsApp opens with the amount, ready to send to your family.'), [
      t('Can you please pay my maintenance?'),
      `${societyName}, ${person.flat}`,
      t('{0} by {1}', formatRupees(due.amount), day(due.by)),
      ...(home.upi ? [`${t('UPI ID')}: ${home.upi}`] : []),
      t('Please write {0} in the payment note, and tell me when it is paid.', person.flat),
    ]);
  return (
    <Screen
      footer={
        <>
          <Footer>
            <Button big label={t('Pay {0}', formatRupees(due.amount))} onPress={pay} />
            <Button kind="other" label={t('I have already paid')} onPress={once(() => setClaiming(true))} />
            <Button kind="other" label={t('Ask my family to pay')} onPress={askFamily} />
            {seeReceipt}
          </Footer>
          {help}
        </>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('{0} maintenance', month(due.month))}</Heading>
      <Heading role="none" style={{ fontSize: 68, lineHeight: 84 }}>{formatRupees(due.amount)}</Heading>
      {due.earlier > 0 && <Amounts parts={[{ label: month(due.month), amount: due.amount - due.earlier }, { label: t('Earlier dues'), amount: due.earlier }]} />}
      <Body>{t('Please pay by {0}. It goes straight to the society’s bank account.', day(due.by))}</Body>
    </Screen>
  );
}
