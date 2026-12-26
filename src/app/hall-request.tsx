import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Screen } from '@/components/ui';
import { findBooking, hallParts, isOwnBooking } from '@/data/hall';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useOnce } from '@/use-once';

/** One request: its own flat follows or cancels it, and the committee answers it. */
export default function HallRequestScreen() {
  const { t, day, clock } = useLanguage();
  const { person, extras, shared } = useSession();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const show = useMessage();
  const once = useOnce();
  const booking = person && extras.hall.on ? findBooking(extras, person, id) : null;
  if (!person || !booking) return <Redirect href="/hall" />;

  const { date, part, reason, state, flat, name, charge } = booking;
  const own = isOwnBooking(person, booking);
  const { label, from, to } = hallParts[part];
  const save = async (change: () => Promise<'saved' | 'taken' | 'own' | 'away'>) => {
    if (busy) return;
    setBusy(true);
    const saved = await change();
    setBusy(false);
    if (saved === 'away') return show(t('Nestly can’t be reached. Check the internet and try again.'));
    if (saved === 'taken') show(t('Someone else has already answered this one.'));
    if (saved === 'own') show(t('Someone from another flat on the committee will answer.'));
    setSure(false);
  };
  const answer = (yes: boolean) => once(() => save(() => shared.answerHall(id, yes)));
  const cancel = once(() => save(() => shared.cancelHall(id)));

  const buttons = () => {
    if (sure) {
      return (
        <>
          <Body style={{ color: colors.ink }}>{t('Cancel this booking?')}</Body>
          <Button label={t(busy ? 'Please wait' : 'Yes, cancel it')} onPress={cancel} />
          <Button kind="other" label={t('No, keep it')} onPress={() => setSure(false)} />
        </>
      );
    }
    if (state === 'asked' && !own) {
      return (
        <>
          <Button label={t(busy ? 'Please wait' : 'Yes, book it')} onPress={answer(true)} />
          <Button kind="other" label={t('No, not possible')} onPress={answer(false)} />
        </>
      );
    }
    if (state === 'asked' || state === 'booked') return <Button kind="other" label={t('Cancel it')} onPress={once(() => setSure(true))} />;
    return null;
  };
  const states = { asked: t('Waiting for an answer'), booked: t('Booked'), refused: t('Not possible'), cancelled: t('Cancelled') };

  return (
    <Screen footer={<Footer>{buttons()}</Footer>}>
      <BackButton onPress={goBack} />
      <Heading>{day(date)}</Heading>
      <Body style={{ fontFamily: fonts.strong, fontSize: 26, lineHeight: 36, color: colors.ink }}>{states[state]}</Body>
      <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>
        {`${t(label)}\n${t('{0} to {1}', clock(`${date}T${from}`), clock(`${date}T${to}`))}\n${t(reason)}`}
        {!own && `\n${t('{0}, {1}', flat, name)}`}
      </Body>
      {!!charge && <Body>{t('One booking costs {0}.', formatRupees(charge))}</Body>}
      {state === 'asked' && own && <Body>{t('Someone from another flat on the committee will answer.')}</Body>}
    </Screen>
  );
}
