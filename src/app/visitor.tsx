import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useMessage } from '@/components/message';
import { GateScene } from '@/components/scenes';
import { Body, Button, CallBar, Footer, Heading, Screen } from '@/components/ui';
import type { FlatAnswer, Reason, Visitor, VisitorAnswer } from '@/data/types';
import { whyOf } from '@/data/visits';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useCall } from '@/use-call';

const here = { Guest: 'A guest for your home.', Delivery: 'A delivery for your home.', Repair: 'Here to do a repair.', Cab: 'A cab for your home.' } as const satisfies Record<Reason, string>;

export default function VisitorScreen() {
  const { t } = useLanguage();
  const { answerVisitor, home } = useSession();
  const show = useMessage();
  const call = useCall();
  /** Kept here, as an answered visitor is no longer waiting. */
  const [answered, setAnswered] = useState<{ visitor: Visitor; stands: FlatAnswer['result']; first: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const visitor = answered?.visitor ?? home?.visitor;
  // Someone else at home has just answered.
  if (!visitor) return <Redirect href="/home" />;

  const callGuard = () => call('guard');
  const goHome = () => router.dismissTo('/home');

  const answer = async (wanted: VisitorAnswer) => {
    if (busy) return;
    setBusy(true);
    const stands = await answerVisitor(visitor.id, wanted);
    setBusy(false);
    if (stands === 'away') show(t('Nestly can’t be reached. Check the internet and try again.'));
    else setAnswered({ visitor, stands, first: stands === wanted });
  };

  if (answered) {
    const kept = answered.stands === 'gate';
    return (
      <Screen
        footer={
          <Footer>
            <Button label={t('Done')} onPress={goHome} />
            <Button kind="other" label={t('That was a mistake. Call the guard')} onPress={callGuard} />
          </Footer>
        }>
        <View style={{ height: 60 }} />
        <Heading style={{ fontSize: 40, lineHeight: 52 }}>{kept ? t('The guard will keep your parcel') : t(answered.stands === 'in' ? '{0} can come in' : '{0} will not come in', visitor.name)}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{t(answered.first ? 'The guard has been told.' : 'This was answered before you.')}</Body>
        {kept && <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('Collect it at the gate when you can.')}</Body>}
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('If this is wrong, call the guard. They can change it.')}</Body>
      </Screen>
    );
  }

  return (
    <Screen
      scene={<GateScene visitor label={t(visitor.reason === 'Repair' ? 'A visitor with a tool bag waiting beside the guard at the gate' : 'A visitor waiting beside the guard at the gate')} />}
      footer={
        <>
          <Footer>
            <Button big icon="tick" label={t('Let {0} in', visitor.name)} onPress={() => answer('in')} />
            {visitor.reason === 'Delivery' && <Button big kind="other" icon="parcel" label={t('Leave it at the gate')} onPress={() => answer('gate')} />}
            <Button big kind="other" icon="cross" label={t('Do not let in')} onPress={() => answer('out')} />
          </Footer>
          <CallBar calls={[{ label: t('Not sure? Call the guard'), onPress: callGuard }]} />
        </>
      }>
      <Heading style={{ fontSize: 38, lineHeight: 50 }}>{t('{0} is at the gate', visitor.name)}</Heading>
      {visitor.company || visitor.plate ? (
        <Body style={{ fontFamily: fonts.strong, fontSize: 26, lineHeight: 36, color: colors.ink }}>{whyOf(t, visitor)}</Body>
      ) : (
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{visitor.guardName && visitor.reason === 'Repair' ? t('Here to do a repair. Guard {0} is at the gate too.', visitor.guardName) : t(here[visitor.reason])}</Body>
      )}
    </Screen>
  );
}
