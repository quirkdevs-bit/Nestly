import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { BackButton, Body, Button, Heading, Screen } from '@/components/ui';
import type { WaterSupply } from '@/data/types';
import { byTime, usesWater, WATER_DAYS, waterDays, waterNow, waterOn } from '@/data/water';
import { goBack } from '@/go-back';
import { dayName } from '@/i18n/day-name';
import { useLanguage } from '@/i18n/language';
import { isToday, localIso, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';

const WEEK = 7;

/** Whether water has come today, when it usually comes, and how the last days went. */
export default function WaterScreen() {
  const { t, day, clock, when } = useLanguage();
  const { access, extras } = useSession();
  const [days, setDays] = useState(WEEK);
  const { water } = extras;

  const at = (time: number) => (isToday(localIso(time)) ? clock(localIso(time)) : when(localIso(time)));
  const change = access.sharedWork && <Button kind={usesWater(water) ? 'other' : 'main'} label={t(usesWater(water) ? 'Change the usual times' : 'Write the usual times')} onPress={() => router.push('/water-times')} />;
  if (!usesWater(water))
    return (
      <Screen>
        <BackButton onPress={goBack} />
        <Heading>{t('Water')}</Heading>
        <Body>{t('Write when water usually comes. The guard then writes down when it really comes and stops, and everyone can see it here.')}</Body>
        {change}
      </Screen>
    );

  const now = waterNow(water);
  const running = now.state === 'running';
  /** The day is above it, so only the clock. Water can run past midnight. */
  const span = ({ came, stopped }: WaterSupply) => {
    const from = clock(localIso(came));
    if (stopped) return t('{0} to {1}', from, clock(localIso(stopped)));
    return running && now.supply.came === came ? t('Running since {0}', from) : t('From {0}. Nobody wrote down when it stopped.', from);
  };
  const lines = (supplies: WaterSupply[]) => supplies.map((s) => <Text key={s.id} style={styles.small}>{span(s)}</Text>);
  const past = waterDays(water, days);
  const came = past.filter((d) => d.supplies.length).length;
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Water')}</Heading>
      <View style={styles.today}>
        <Text style={styles.now}>{t(running ? 'Water is running now' : now.state === 'came' ? 'Water came today' : now.state === 'none' ? 'No water has been written down today' : 'Water has not come yet today')}</Text>
        {running && !isToday(localIso(now.supply.came)) && <Text style={styles.small}>{t('Running since {0}', at(now.supply.came))}</Text>}
        {lines(waterOn(water, todayIso()))}
      </View>
      <Text role="heading" style={styles.title}>{t('It usually comes')}</Text>
      <View style={{ gap: 4 }}>
        {byTime(water.times).map((time) => (
          <Text key={time.id} style={styles.usual}>{t('{0} to {1}', clock(`T${time.from}`), clock(`T${time.to}`))}</Text>
        ))}
      </View>
      {change}
      {past.length > 0 && (
        <>
          <Text role="heading" style={styles.title}>{past.length > 1 ? t('Came on {0} of the last {1} days', came, past.length) : t('Earlier')}</Text>
          <Body>{t('As the guard wrote it down at the gate, so something may be missing.')}</Body>
          <View>
            {past.map(({ date, supplies }) => (
              <View key={date} style={styles.day}>
                <Text style={styles.date}>{dayName({ t, day }, date)}</Text>
                {supplies.length ? lines(supplies) : <Text style={[styles.small, styles.missing]}>{t('No water written down')}</Text>}
              </View>
            ))}
          </View>
          {days === WEEK && past.length === WEEK && <Button kind="other" label={t('See the last 30 days')} onPress={() => setDays(WATER_DAYS)} />}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  today: { backgroundColor: colors.surface, borderRadius: 18, padding: 18, gap: 6 },
  now: { fontFamily: fonts.strong, fontSize: 25, lineHeight: 35, color: colors.ink },
  title: { fontFamily: fonts.strong, fontSize: 24, lineHeight: 33, color: colors.ink, marginTop: 10 },
  usual: { fontFamily: fonts.body, fontSize: 21, lineHeight: 30, color: colors.ink },
  day: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 12, gap: 4 },
  date: { fontFamily: fonts.strong, fontSize: 21, lineHeight: 29, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 19, lineHeight: 27, color: colors.muted },
  missing: { fontFamily: fonts.strong, color: colors.clay },
});
