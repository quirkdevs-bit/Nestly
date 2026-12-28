import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { DayEntry } from '@/components/day-entry';
import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Screen } from '@/components/ui';
import { canBePaidBackOn, heldCredits } from '@/data/credits';
import { sendTo } from '@/data/moving';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useOnce } from '@/use-once';

/** One person's credit. The money is sent outside Nestly; here it is only written down. */
export default function PayBackScreen() {
  const { t, day } = useLanguage();
  const { person, extras, shared } = useSession();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const show = useMessage();
  const once = useOnce();
  const credit = person && heldCredits(extras, person).find((c) => c.id === id);
  if (!credit) return <Redirect href="/pay-backs" />;

  const { name, flat, phone, amount, heldOn, paidBack } = credit;
  const today = todayIso();
  const send = async (change: () => Promise<'saved' | 'taken' | 'away'>) => {
    if (busy) return;
    setBusy(true);
    const saved = await change();
    setBusy(false);
    if (saved === 'away') return show(t('Nestly can’t be reached. Check the internet and try again.'));
    if (saved === 'taken') show(t('Someone else has already answered this one.'));
    setAsking(false);
  };
  if (asking) {
    return (
      <DayEntry
        allowed={(date) => canBePaidBackOn(credit, date, today)}
        wrong="Write a day after they moved out, up to today."
        onBack={() => setAsking(false)}
        onDay={(on) => once(() => void send(() => shared.payBack(id, on)))()}
      />
    );
  }
  const own = flat === person.flat;
  const upi = sendTo(extras, flat, heldOn!);
  return (
    <Screen
      footer={
        <Footer>
          {paidBack ? (
            <Button kind="other" label={t(busy ? 'Please wait' : 'That is wrong. It is not paid yet')} onPress={once(() => void send(() => shared.undoPayBack(id)))} />
          ) : own ? null : (
            <Button label={t('I have paid it back')} onPress={once(() => setAsking(true))} />
          )}
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{paidBack ? t('{0} is paid back to {1}', formatRupees(amount), name) : t('Pay {0} back to {1}', formatRupees(amount), name)}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{`${flat}\n${phone ? `${phone.slice(0, 5)} ${phone.slice(5)}\n` : ''}${t('Moved out on {0}', day(heldOn!))}`}</Body>
      {paidBack ? (
        <>
          <Body style={{ fontFamily: fonts.strong, color: colors.ink }}>{`${t('Paid on {0}', day(paidBack.on))}\n${t('Written by {0}', paidBack.by)}`}</Body>
          <Body>{t('It counts as money spent in “Society accounts”, without their name.')}</Body>
        </>
      ) : own ? (
        <Body>{t('Someone from another flat must record this.')}</Body>
      ) : (
        <>
          {upi && <Body style={{ color: colors.ink, fontFamily: fonts.strong }}>{t('{0} wrote this UPI ID: {1}', upi.name, upi.payTo!)}</Body>}
          <Body>{upi ? t('Check that your payment app shows their name before you pay. Pay from the society’s bank account, then come back here.') : t('Call them and ask where to send it. Pay from the society’s bank account, then come back here.')}</Body>
        </>
      )}
    </Screen>
  );
}
