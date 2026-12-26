import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { GateScene } from '@/components/scenes';
import { useMessage } from '@/components/message';
import { Body, Button, Heading, LanguageButton, NowCard, Problem, Screen, UndoBar } from '@/components/ui';
import type { Visit } from '@/data/types';
import { canChange, insideNow, secondsLeft } from '@/data/visits';
import { useLanguage } from '@/i18n/language';
import { isToday, localIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useNow } from '@/use-now';
import { useOnce } from '@/use-once';

export default function GateScreen() {
  const { t, when, clock } = useLanguage();
  const { gate, guard, gateWork, setDraft } = useSession();
  const { visits, answerOf, setLeft, stale } = gateWork;
  const show = useMessage();
  const [justLeft, setJustLeft] = useState<Visit | null>(null);
  const once = useOnce(); // The next person in the list looks much like the last.
  const waiting = visits.filter((v) => !v.done);
  const now = useNow(waiting.length > 0);
  useFocusEffect(useCallback(() => () => setJustLeft(null), []));
  if (!gate || !guard) return null;

  const inside = insideNow(visits);
  const newVisitor = () => {
    setDraft({});
    router.push('/visit-flat');
  };
  const leave = (visit: Visit) =>
    once(async () => {
      if (await setLeft(visit.id, true)) setJustLeft(visit);
      else show(t('Nestly can’t be reached. Check the internet and try again.'));
    });
  const undo = async () => {
    if (!justLeft || (await setLeft(justLeft.id, false))) setJustLeft(null);
    else show(t('Nestly can’t be reached. Check the internet and try again.'));
  };
  const waitingFor = (visit: Visit) => {
    const answer = answerOf(visit, now);
    if (answer) return t(answer.result === 'in' ? 'Let them in' : 'Do not let in');
    return secondsLeft(visit, now) ? t('Asking {0}', visit.flat) : t('No answer. Call the flat.');
  };
  const cameAt = (visit: Visit) => {
    const at = localIso(visit.answer?.at ?? visit.askedAt);
    return isToday(at) ? t('{0}, came {1}', t(visit.reason), clock(at)) : t('{0}, {1}', t(visit.reason), when(at));
  };

  return (
    <Screen
      scene={
        <>
          <GateScene label={t('The gate')} />
          <LanguageButton onPress={() => router.push('/me')} />
        </>
      }>
      <Heading style={{ fontSize: 30, lineHeight: 40 }}>{t('{0}, {1}', t('Gate {0}', gate.number), guard.name)}</Heading>
      {stale && <Problem>{t('Nestly can’t be reached. Answers may be missing. Please call the flat.')}</Problem>}
      {waiting.map((visit) => (
        <NowCard
          key={visit.id}
          title={waitingFor(visit)}
          detail={t('{0}, {1}', visit.name, visit.flat)}
          action={t('Open')}
          onPress={() => router.push({ pathname: '/visit-answer', params: { id: visit.id } })}
        />
      ))}
      <Button big label={t('New visitor')} onPress={newVisitor} />
      <Button big kind="other" label={t('Guest has a code')} onPress={() => router.push('/guest-code')} />
      {canChange(visits, now).length > 0 && <Button big kind="other" label={t('A flat changed its answer')} onPress={() => router.push('/visit-change')} />}
      <Body style={styles.title}>{inside.length ? t('Inside now: {0}', inside.length) : t('Nobody is inside now')}</Body>
      {justLeft && <UndoBar text={t('{0} has left.', justLeft.name)} onUndo={undo} />}
      <View>
        {inside.map((visit) => (
          <View key={visit.id} style={styles.visitor}>
            <View style={{ flex: 1 }}>
              <Body style={styles.name}>{t('{0}, {1}', visit.name, visit.flat)}</Body>
              <Body style={{ fontSize: 18, lineHeight: 26 }}>{cameAt(visit)}</Body>
            </View>
            <Pressable
              role="button"
              aria-label={t('Record that {0} has left', visit.name)}
              onPress={leave(visit)}
              style={({ pressed }) => [styles.left, pressed && { opacity: 0.7 }]}>
              <Text style={styles.leftText}>{t('Left')}</Text>
            </Pressable>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.strong, fontSize: 21, color: colors.ink, marginTop: 6 },
  visitor: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontFamily: fonts.strong, fontSize: 21, color: colors.ink },
  left: { minHeight: 62, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 18, justifyContent: 'center' },
  leftText: { fontFamily: fonts.strong, fontSize: 19, lineHeight: 27, color: colors.ink },
});
