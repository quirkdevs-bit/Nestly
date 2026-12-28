import { Redirect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { NoAnswer } from '@/components/no-answer';
import { Text } from '@/components/text';
import { BackButton, Body, Button, Heading, Screen } from '@/components/ui';
import { arrivalDays } from '@/data/arrivals';
import { helperKinds } from '@/data/helpers';
import type { Arrival } from '@/data/types';
import { whyOf } from '@/data/visits';
import { goBack } from '@/go-back';
import { dayName } from '@/i18n/day-name';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useLoaded } from '@/use-loaded';

/** Days shown before "See older days". */
const FIRST = 7;

/** Everyone who came to this home in the last 90 days, newest first. */
export default function WhoCameScreen() {
  const { person } = useSession();
  return !person || person.livesElsewhere ? <Redirect href="/home" /> : <WhoCame flat={person.flat} />;
}

function WhoCame({ flat }: { flat: string }) {
  const { t, day, clock } = useLanguage();
  const { arrivals } = useSession();
  const [all, setAll] = useState(false);
  // Read once when it opens, not each time the session is.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { loaded, again } = useLoaded(useCallback(() => arrivals(), [flat]));
  if (loaded === 'away') return <NoAnswer onTryAgain={again} />;

  const days = arrivalDays(loaded ?? []);
  const when = ({ came, left, answer }: Arrival) => (answer === 'in' ? (left ? t('{0} to {1}', clock(came), clock(left)) : t('Came {0}', clock(came))) : clock(came));
  const note = ({ answer }: Arrival) =>
    answer === 'out' ? t('Did not come in') : answer === 'gate' ? t('Left at the gate') : answer === 'none' ? t('No one answered. They did not come in.') : answer ? '' : t('No answer was written down.');
  const hasHelp = loaded?.some((a) => helperKinds.some((kind) => kind === a.why));
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Who came to my home')}</Heading>
      <Body>{t('The last 90 days, as the guard wrote it down. Only people who live in {0} see this list.', flat)}</Body>
      {!loaded && <Body>{t('Please wait')}</Body>}
      {loaded && !days.length && <Body style={styles.none}>{t('Nobody has come yet.')}</Body>}
      {(all ? days : days.slice(0, FIRST)).map(({ date, arrivals: those }) => (
        <View key={date} style={{ marginTop: 6 }}>
          <Heading style={styles.date}>{dayName({ t, day }, date)}</Heading>
          {those.map((a) => (
            <View key={a.id} style={styles.row}>
              <Text style={styles.name}>{t('{0}, {1}', a.name, whyOf(t, { ...a, reason: a.why }))}</Text>
              <Body>{when(a)}</Body>
              {!!note(a) && <Body>{note(a)}</Body>}
            </View>
          ))}
        </View>
      ))}
      {hasHelp && <Body>{t('Daily help may have gone to other homes too.')}</Body>}
      {!all && days.length > FIRST && <Button kind="other" label={t('See older days')} onPress={() => setAll(true)} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  none: { fontSize: 22, lineHeight: 31, color: colors.ink },
  date: { fontFamily: fonts.strong, fontSize: 23, lineHeight: 31, marginBottom: 6 },
  row: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 12 },
  name: { fontFamily: fonts.strong, fontSize: 21, lineHeight: 29, color: colors.ink },
});
