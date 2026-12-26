import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { PhotoField } from '@/components/photo-field';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { canBePaidOn, expenseKinds } from '@/data/expenses';
import { isPublished } from '@/data/statements';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

/** The bill's photo, with everything else shown once more before it is saved. */
export default function ExpenseBillScreen() {
  const { t, day, month: monthName } = useLanguage();
  const { person, extras, shared } = useSession();
  const params = useLocalSearchParams<{ amount?: string; kind?: string; words?: string; paidOn?: string }>();
  const [bill, setBill] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [without, setWithout] = useState(false); // Asking whether to save it with no bill.
  const [saved, setSaved] = useState(false);
  const once = useOnce();

  const amount = Number(params.amount);
  const kind = expenseKinds.find((k) => k === params.kind);
  const { words = '', paidOn = '' } = params;
  const today = todayIso();
  if (!person || !amount || !kind || !canBePaidOn(paidOn, today)) return <Redirect href="/expense-amount" />;

  if (saved) {
    return (
      <Screen footer={<Footer><Button label={t('Done')} onPress={once(() => router.dismissTo({ pathname: '/accounts', params: { month: paidOn.slice(0, 7) } }))} /></Footer>}>
        <View style={{ height: 40 }} />
        <Heading style={{ fontSize: 40, lineHeight: 52 }}>{t('{0} is saved', formatRupees(amount))}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{t(extras.tenantsSeeAccounts ? 'Everyone can now see it in “Society accounts”.' : 'Owners can now see it in “Society accounts”.')}</Body>
      </Screen>
    );
  }

  const save = once(async () => {
    if (busy) return;
    if (!bill && !without) return setWithout(true);
    setBusy(true);
    setProblem('');
    const result = await shared.addExpense({ kind, words, amount, paidOn, bill });
    setBusy(false);
    if (result === 'sent') setSaved(true);
    else setProblem(t(result === 'photo' ? 'This photo can’t be sent. Take it away, or use another one.' : 'Nestly can’t be reached. Check the internet and try again.'));
  });
  if (without) {
    const back = () => {
      if (busy) return;
      setWithout(false);
      setProblem('');
    };
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{problem}</Problem>
            <Button label={t('No, add a photo')} onPress={once(back)} />
            <Button kind="other" label={t(busy ? 'Please wait' : 'Yes, save it without a bill')} onPress={save} />
          </Footer>
        }>
        <BackButton onPress={back} />
        <Heading>{t('Save it without a bill?')}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{`${formatRupees(amount)}\n${words || t(kind)}\n${day(paidOn)}`}</Body>
        <Body>{t('It will say “No bill” to everyone who can see “Society accounts”.')}</Body>
      </Screen>
    );
  }
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button big label={t(busy ? 'Please wait' : 'Save the expense')} onPress={save} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('Show the bill')}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{`${formatRupees(amount)}\n${words || t(kind)}\n${day(paidOn)}`}</Body>
      <Body>{t('Anyone who can see “Society accounts” can open this photo.')}</Body>
      {isPublished(extras, paidOn.slice(0, 7)) && <Body>{t('The statement for {0} is already out. This will show in the next one as a correction.', monthName(paidOn.slice(0, 7)))}</Body>}
      <PhotoField
        photo={bill}
        onChange={(photo) => {
          setBill(photo);
          setProblem('');
        }}
        alt={t('Photo of the bill')}
        take={t('Take a photo of the bill')}
      />
    </Screen>
  );
}
