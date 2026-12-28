import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { canAskFor, hallParts, hallReasons, isFree } from '@/data/hall';
import type { HallPart } from '@/data/types';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

/** The whole request on one page, before it is sent. */
export default function HallAskScreen() {
  const { t, day, clock } = useLanguage();
  const { person, extras, shared } = useSession();
  const { date = '', part = '', reason = '' } = useLocalSearchParams<{ date: string; part: string; reason: string }>();
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const show = useMessage();
  const once = useOnce();
  if (!person || !extras.hall.on) return <Redirect href="/home" />;

  if (sent) {
    return (
      <Screen footer={<Footer><Button label={t('Done')} onPress={once(() => router.dismissTo('/home'))} /></Footer>}>
        <View style={{ height: 40 }} />
        <Heading style={{ fontSize: 40, lineHeight: 52 }}>{t('Your request is sent')}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('Nothing is booked yet. The committee will answer, and you will see it under “Community hall”.')}</Body>
      </Screen>
    );
  }

  const why = hallReasons.find((r) => r === reason);
  const known = Object.hasOwn(hallParts, part) ? (part as HallPart) : null;
  // While it is being sent, the time stops being free because of this very request.
  if (!why || !known || !canAskFor(date, todayIso()) || (!busy && !isFree(extras, date, known))) return <Redirect href="/hall" />;

  const { label, from, to } = hallParts[known];
  const { charge } = extras.hall;
  const send = once(async () => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    const saved = await shared.askForHall({ date, part: known, reason: why });
    setBusy(false);
    if (saved === 'sent') return setSent(true);
    if (saved === 'many') return setProblem(t('Your flat already has 3 bookings or requests. Cancel one first.'));
    if (saved === 'away') return setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
    show(t('Another flat asked for this time first. Please choose another.'));
    router.dismissTo('/hall');
  });
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button big label={t(busy ? 'Please wait' : 'Send the request')} onPress={send} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('Is this right?')}</Heading>
      <Heading role="none" style={{ fontSize: 40, lineHeight: 52 }}>{day(date)}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>
        {`${t(label)}\n${t('{0} to {1}', clock(`${date}T${from}`), clock(`${date}T${to}`))}\n${t(why)}`}
      </Body>
      <Body>{charge ? `${t('One booking costs {0}.', formatRupees(charge))} ${t('The committee will tell you how to pay.')}` : t('Booking is free.')}</Body>
    </Screen>
  );
}
