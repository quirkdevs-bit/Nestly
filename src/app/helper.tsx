import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useMessage } from '@/components/message';
import { NoAnswer } from '@/components/no-answer';
import { Text } from '@/components/text';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import type { Helper, HelperTime } from '@/data/types';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { addMonths, isToday, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useCall } from '@/use-call';
import { useLoaded } from '@/use-loaded';
import { useOnce } from '@/use-once';

/** One helper: the days they came, their number, and the way to stop them coming in. */
export default function HelperScreen() {
  const { helpers } = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [ending, setEnding] = useState<Helper | null>(null); // The page stays until the answer is known.
  const helper = ending ?? helpers.find((h) => h.id === id);
  if (!helper) return <Redirect href="/home" />;
  return <HelperPage helper={helper} ending={!!ending} setEnding={(on) => setEnding(on ? helper : null)} />;
}

function HelperPage({ helper, ending, setEnding }: { helper: Helper; ending: boolean; setEnding: (on: boolean) => void }) {
  const { t, day, month, clock } = useLanguage();
  const { helperWork, alerts } = useSession();
  const { id, helperId, name, kind, cameToday, tell, worksHere } = helper;
  const call = useCall();
  const show = useMessage();
  const once = useOnce();
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState('');
  const [back, setBack] = useState(0); // 1 shows last month.
  const [turning, setTurning] = useState(false);
  // Asked again when they come while this is open.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { loaded, again } = useLoaded(useCallback(() => helperWork.days({ id, helperId }), [id, helperId, cameToday, worksHere]));

  if (asking) {
    const keep = () => {
      if (ending) return;
      setProblem('');
      setAsking(false);
    };
    const end = once(async () => {
      if (ending) return;
      setEnding(true);
      setProblem('');
      const result = await helperWork.end(id);
      if (result === 'away') {
        setEnding(false);
        return setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
      }
      show(t('{0} is off your list.', name));
      router.dismissTo('/home');
    });
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{problem}</Problem>
            <Button label={t(ending ? 'Please wait' : 'Yes, take them off')} onPress={end} />
            <Button kind="other" label={t('No, keep them')} onPress={keep} />
          </Footer>
        }>
        <BackButton onPress={keep} />
        <Heading>{t('Take {0} off your list?', name)}</Heading>
        <Body style={styles.large}>{t('The guard will ask you before letting them in. You will no longer see the days they came.')}</Body>
      </Screen>
    );
  }

  if (!worksHere)
    return (
      <Screen
        footer={
          <Footer>
            <Button label={t('Call {0}', name)} onPress={() => call(helper)} />
            <Button kind="other" label={t(worksHere === null ? 'They no longer come' : 'Take them off my list')} onPress={once(() => setAsking(true))} />
          </Footer>
        }>
        <BackButton onPress={goBack} />
        <Heading>{name}</Heading>
        <Body>{t(kind)}</Body>
        {worksHere === null ? (
          <>
            <Body style={styles.large}>{t('When {0} next comes, the guard asks them if they work for your home.', name)}</Body>
            <Body>{t('After they say yes, you see the days they come, and the guard lets them in without asking you.')}</Body>
          </>
        ) : (
          <>
            <Body style={styles.large}>{t('{0} told the guard that they do not work for your home.', name)}</Body>
            <Body>{t('The guard will ask you before letting them in. If this is wrong, talk to them, and take them off your list. You can add them again after 7 days.')}</Body>
          </>
        )}
      </Screen>
    );
  if (loaded === 'away') return <NoAnswer onTryAgain={again} />;
  const turn = once(async () => {
    if (turning) return;
    setTurning(true);
    const saved = await helperWork.tell(id, !tell);
    setTurning(false);
    if (!saved) show(t('Nestly can’t be reached. Check the internet and try again.'));
  });
  const thisMonth = todayIso().slice(0, 7);
  const shown = addMonths(thisMonth, -back);
  const days = loaded?.filter((d) => d.date.startsWith(shown));
  const times = ({ came, left }: HelperTime) => (left ? t('{0} to {1}', clock(came), clock(left)) : t('Came {0}', clock(came)));
  return (
    <Screen
      footer={
        <Footer>
          <Button label={t('Call {0}', name)} onPress={() => call(helper)} />
          <Button kind="other" label={t('They no longer come')} onPress={once(() => setAsking(true))} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{name}</Heading>
      <Body>{t(kind)}</Body>
      <View style={styles.messages}>
        <Body style={{ color: colors.ink }}>{tell ? t('Your home gets a message when {0} comes and when they leave.', name) : t('Do you want a message when {0} comes and when they leave?', name)}</Body>
        {tell && (alerts.state === 'off' || alerts.state === 'blocked') && <Body>{t('Alerts are off on this phone, so it shows none.')}</Body>}
        <Button kind="other" label={t(turning ? 'Please wait' : tell ? 'Stop these messages' : 'Yes, tell us')} onPress={turn} />
      </View>
      {!days ? (
        <Body>{t('Please wait')}</Body>
      ) : (
        <>
          <Text style={styles.count}>{days.length === 1 ? t('{0}: came on 1 day', month(shown)) : t('{0}: came on {1} days', month(shown), days.length)}</Text>
          <Body>{t('As the guard wrote it down at the gate. They may have gone to other homes too.')}</Body>
          <Button kind="other" label={back ? t('See {0}', month(thisMonth)) : t('See {0}', month(addMonths(thisMonth, -1)))} onPress={() => setBack(back ? 0 : 1)} />
          <View>
            {days.map((d) => (
              <View key={d.date} style={styles.day}>
                <Text style={styles.date}>{isToday(d.date) ? t('Today') : day(d.date)}</Text>
                {d.times.map((time) => (
                  <Body key={time.came}>{times(time)}</Body>
                ))}
              </View>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  large: { fontSize: 22, lineHeight: 31 },
  count: { fontFamily: fonts.strong, fontSize: 24, lineHeight: 33, color: colors.ink },
  messages: { backgroundColor: colors.surface, borderRadius: 18, padding: 18, gap: 12 },
  day: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 12 },
  date: { fontFamily: fonts.strong, fontSize: 20, lineHeight: 28, color: colors.ink },
});
