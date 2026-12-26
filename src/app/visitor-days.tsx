import { StyleSheet, View } from 'react-native';

import { NoAnswer } from '@/components/no-answer';
import { Text } from '@/components/text';
import { BackButton, Body, Heading, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useLoaded } from '@/use-loaded';

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** How many visitors came on each of the last 14 days. The committee gets nothing finer. */
export default function VisitorDaysScreen() {
  const { t, day } = useLanguage();
  const { shared } = useSession();
  const { loaded, again } = useLoaded(shared.visitorCounts);
  if (loaded === 'away') return <NoAnswer onTryAgain={again} />;
  const most = Math.max(1, ...(loaded ?? []).map((d) => d.visits));
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Visitors each day')}</Heading>
      <Body>{t('Only how many came. Who they were and which flat they visited is not shown.')}</Body>
      {!loaded && <Body>{t('Please wait')}</Body>}
      <View>
        {loaded?.map(({ date, visits }) => (
          <View key={date} style={styles.row}>
            <View style={styles.words}>
              <Text style={styles.day}>{date === todayIso() ? t('Today') : `${t(weekdays[new Date(date).getUTCDay()])}, ${day(date)}`}</Text>
              <Text style={styles.count}>{visits === 0 ? t('No visitors') : visits === 1 ? t('1 visitor') : t('{0} visitors', visits)}</Text>
            </View>
            <View style={[styles.bar, { width: `${(visits / most) * 100}%` }]} />
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 12, gap: 8 },
  words: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 },
  day: { fontFamily: fonts.body, fontSize: 20, lineHeight: 28, color: colors.ink },
  count: { fontFamily: fonts.strong, fontSize: 20, lineHeight: 28, color: colors.ink },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.border },
});
