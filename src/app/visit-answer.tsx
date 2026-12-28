import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Icon, Problem, Screen } from '@/components/ui';
import type { FlatAnswer } from '@/data/types';
import { orders, secondsLeft, whyOf } from '@/data/visits';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useNow } from '@/use-now';

/** Waiting for a flat, phoning it if nobody answers, then the answer in one glance. */
export default function VisitAnswerScreen() {
  const { t } = useLanguage();
  const { gateWork, online } = useSession();
  const { visits, answerOf, stale } = gateWork;
  const show = useMessage();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [calling, setCalling] = useState<{ name: string; phone: string } | 'none' | null>(null);
  const [busy, setBusy] = useState(false);
  const visit = visits.find((v) => v.id === id);
  const now = useNow(!!visit && !visit.answer);
  if (!visit) return <Redirect href="/gate" />;

  const goGate = () => router.dismissTo('/gate');
  const answer = answerOf(visit, now);
  const away = () => show(t('Nestly can’t be reached. Check the internet and try again.'));

  if (answer) {
    const allowed = answer.result === 'in';
    const kept = answer.result === 'gate';
    const done = () => {
      gateWork.finish(visit.id);
      goGate();
    };
    return (
      <Screen color={allowed ? colors.green : kept ? colors.ink : colors.clay} footer={<Footer><Button big kind="light" label={t('Done')} onPress={done} /></Footer>}>
        <StatusBar style="light" />
        <View accessibilityLiveRegion="assertive" style={styles.answer}>
          <Icon name={allowed ? 'tick' : kept ? 'parcel' : 'cross'} color={colors.white} size={104} />
          <Heading style={styles.answerText}>{t(orders[answer.result])}</Heading>
          {kept && <Body style={styles.answerDetail}>{t('They do not go in.')}</Body>}
          {answer.how === 'told' && <Body style={styles.answerDetail}>{t('The flat said this before they came.')}</Body>}
          {answer.result === 'none' && <Body style={styles.answerDetail}>{t('No one answered')}</Body>}
          <Body style={styles.answerDetail}>{t('{0}, {1}', visit.name, visit.flat)}</Body>
          {!!(visit.company || visit.plate) && <Body style={styles.answerDetail}>{whyOf(t, visit)}</Body>}
        </View>
      </Screen>
    );
  }

  if (calling) {
    const record = (result: FlatAnswer['result']) => async () => {
      if (busy) return;
      setBusy(true);
      const saved = await gateWork.recordCall(visit.id, result);
      setBusy(false);
      if (!saved) away();
    };
    return (
      <Screen
        footer={
          <Footer>
            <Button big icon="tick" label={t('They said yes')} onPress={record('in')} />
            {visit.reason === 'Delivery' && <Button big kind="other" icon="parcel" label={t('Leave it at the gate')} onPress={record('gate')} />}
            <Button big kind="other" icon="cross" label={t('They said no')} onPress={record('out')} />
            <Button big kind="other" label={t('No one answered')} onPress={record('none')} />
          </Footer>
        }>
        <BackButton onPress={() => setCalling(null)} />
        <Heading>{t('What did {0} say?', visit.flat)}</Heading>
        {calling === 'none' && online ? (
          <Body>{t('No phone number is listed for this flat.')}</Body>
        ) : (
          <>
            {calling !== 'none' && <Body style={styles.number}>{t('{0}, {1}', calling.name, `${calling.phone.slice(0, 5)}\u00a0${calling.phone.slice(5)}`)}</Body>}
            <Body>{t('The phone rings the flat. Answer here after the call.')}</Body>
          </>
        )}
      </Screen>
    );
  }

  const left = secondsLeft(visit, now);
  const call = async () => {
    if (busy) return;
    setBusy(true);
    const who = await gateWork.numberToCall(visit.id);
    setBusy(false);
    if (who === 'away') return away();
    setCalling(who);
    // The number stays on the screen too, in case the phone can't dial by itself.
    if (who !== 'none' && Platform.OS !== 'web') Linking.openURL(`tel:+91${who.phone}`).catch(() => {});
  };
  return (
    <Screen footer={left === 0 && <Footer><Button big label={t('Call the flat')} onPress={call} /></Footer>}>
      <BackButton onPress={goGate} />
      <Heading style={{ fontSize: 40, lineHeight: 52 }}>{t('Asking {0}', visit.flat)}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('{0}, {1}', visit.name, whyOf(t, visit))}</Body>
      {stale && <Problem>{t('Nestly can’t be reached. Answers may be missing. Please call the flat.')}</Problem>}
      {left > 0 ? (
        <>
          <Heading role="none" style={styles.seconds}>{left}</Heading>
          <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('Please wait for an answer')}</Body>
        </>
      ) : (
        <View accessibilityLiveRegion="polite" style={styles.silent}>
          <Body style={styles.silentText}>{t('No answer. Call the flat.')}</Body>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  answer: { paddingTop: 60, gap: 14 },
  answerText: { color: colors.white, fontSize: 48, lineHeight: 62 },
  answerDetail: { color: colors.white, fontSize: 24, lineHeight: 34 },
  seconds: { fontSize: 104, lineHeight: 130, marginTop: 20 },
  number: { fontFamily: fonts.strong, fontSize: 24, lineHeight: 34, color: colors.ink },
  silent: { backgroundColor: colors.lamp, borderRadius: 22, padding: 20, marginTop: 20 },
  silentText: { fontFamily: fonts.strong, fontSize: 23, lineHeight: 32, color: colors.ink },
});
