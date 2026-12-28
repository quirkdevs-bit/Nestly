import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PersonRow } from '@/components/person-row';
import { GateScene } from '@/components/scenes';
import { useMessage } from '@/components/message';
import { Body, Button, Heading, LanguageButton, NowCard, Problem, Screen, UndoBar } from '@/components/ui';
import type { Visit } from '@/data/types';
import { canChange, insideNow, keptParcels, orders, secondsLeft, whyOf } from '@/data/visits';
import { runningWater, usesWater } from '@/data/water';
import { useLanguage } from '@/i18n/language';
import { isToday, localIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useNow } from '@/use-now';
import { useOnce } from '@/use-once';

export default function GateScreen() {
  const { t, when, clock } = useLanguage();
  const { gate, guard, gateWork, setDraft } = useSession();
  const { visits, answerOf, setLeft, stale, helpers, water, waterCame, undoWaterCame, waterStopped } = gateWork;
  const show = useMessage();
  const [justLeft, setJustLeft] = useState<Visit | null>(null);
  const [tapped, setTapped] = useState<{ id: string; did: 'came' | 'stopped' } | null>(null);
  const [busy, setBusy] = useState(false);
  const once = useOnce(); // The next person in the list looks much like the last.
  const waiting = visits.filter((v) => !v.done);
  const now = useNow(waiting.length > 0);
  useFocusEffect(useCallback(() => () => {
    setJustLeft(null);
    setTapped(null);
  }, []));
  if (!gate || !guard) return null;

  const inside = insideNow(visits);
  const parcels = keptParcels(visits);
  const wasParcel = justLeft?.answer?.result === 'gate';
  const helping = helpers?.filter((h) => h.inside).length;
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
  const undoBar = justLeft && <UndoBar text={wasParcel ? t('{0} has its parcel.', justLeft.flat) : t('{0} has left.', justLeft.name)} onUndo={undo} />;
  const running = water && runningWater(water);
  const written = water?.supplies.find((s) => s.id === tapped?.id);
  const tappedAt = tapped?.did === 'came' ? written?.came : written?.stopped;
  /** One change at a time: the button turns from "come" to "stopped" under the guard's finger. */
  const waterTap = (work: () => Promise<boolean>) =>
    once(async () => {
      if (busy) return;
      setBusy(true);
      if (!(await work())) show(t('Nestly can’t be reached. Check the internet and try again.'));
      setBusy(false);
    });
  const writeWater = waterTap(async () => {
    setTapped(null);
    const id = running ? (await waterStopped(running.id, true)) && running.id : await waterCame();
    if (id) setTapped({ id, did: running ? 'stopped' : 'came' });
    return !!id;
  });
  const undoWater = waterTap(async () => {
    const done = !tapped || (await (tapped.did === 'came' ? undoWaterCame(tapped.id) : waterStopped(tapped.id, false)));
    if (done) setTapped(null);
    return done;
  });
  const waitingFor = (visit: Visit) => {
    const answer = answerOf(visit, now);
    if (answer) return t(orders[answer.result]);
    return secondsLeft(visit, now) ? t('Asking {0}', visit.flat) : t('No answer. Call the flat.');
  };
  const cameAt = (visit: Visit) => {
    const at = localIso(visit.answer?.at ?? visit.askedAt);
    return isToday(at) ? t('{0}, came {1}', whyOf(t, visit), clock(at)) : t('{0}, {1}', whyOf(t, visit), when(at));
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
      <Button big kind="other" label={helping ? t('Daily help, {0} inside', helping) : t('Daily help')} onPress={() => router.push('/gate-helpers')} />
      {!!water && (usesWater(water) || !!running) && (
        <>
          <Button big kind="other" icon="water" label={t(running ? 'Water has stopped' : 'Water has come')} onPress={writeWater} />
          {tapped && tappedAt ? (
            <UndoBar text={t(tapped.did === 'came' ? 'Water came at {0}.' : 'Water stopped at {0}.', clock(localIso(tappedAt)))} onUndo={undoWater} />
          ) : (
            !!running && <Body>{t('Running since {0}', isToday(localIso(running.came)) ? clock(localIso(running.came)) : when(localIso(running.came)))}</Body>
          )}
        </>
      )}
      {canChange(visits, now).length > 0 && <Button big kind="other" label={t('A flat changed its answer')} onPress={() => router.push('/visit-change')} />}
      {(parcels.length > 0 || wasParcel) && (
        <>
          <Body style={styles.title}>{t('Parcels to collect: {0}', parcels.length)}</Body>
          {wasParcel && undoBar}
          <View>
            {parcels.map((visit) => (
              <PersonRow key={visit.id} title={visit.flat} detail={`${visit.company ? `${t(visit.company)}. ` : ''}${t('{0}. Brought by {1}.', when(localIso(visit.askedAt)), visit.name)}`} action={t('Collected')} spoken={t('{0} has collected the parcel', visit.flat)} onPress={leave(visit)} />
            ))}
          </View>
        </>
      )}
      <Body style={styles.title}>{inside.length ? t('Inside now: {0}', inside.length) : t('Nobody is inside now')}</Body>
      {!wasParcel && undoBar}
      <View>
        {inside.map((visit) => (
          <PersonRow key={visit.id} title={t('{0}, {1}', visit.name, visit.flat)} detail={cameAt(visit)} action={t('Left')} spoken={t('Record that {0} has left', visit.name)} onPress={leave(visit)} />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.strong, fontSize: 21, color: colors.ink, marginTop: 6 },
});
