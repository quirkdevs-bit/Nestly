import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { SafetyLine } from '@/components/safety-row';
import { Text } from '@/components/text';
import { BackButton, Body, Heading, ListRow, Screen } from '@/components/ui';
import { dueText, fireList, fireStanding, type FirePart } from '@/data/safety';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';

/** Where the society stands on fire safety, for everyone. It says only what is written down, never that a building is safe or lawful. */
export default function FireScreen() {
  const { t, day } = useLanguage();
  const { access, extras } = useSession();
  const today = todayIso();
  const { state, passed, missing, close } = fireStanding(extras, today);
  const counts = state === 'empty' ? [] : [passed && t('Out of date: {0}', passed), missing && t('Not written down: {0}', missing), close && t('Date is close: {0}', close)].filter((line) => !!line);

  const line = ({ kind, state: how, items }: FirePart) => {
    const [first] = items;
    const lines = first
      ? [...(items.length > 1 ? [t('{0} on the list. The first date:', items.length)] : []), dueText(t, first, today, `${day(first.dueOn)} ${first.dueOn.slice(0, 4)}`)]
      : [t(how === 'notNeeded' ? 'The committee says it is not needed here' : 'Nothing written down yet')];
    return <SafetyLine key={kind} title={t(kind)} lines={lines} urgent={how === 'passed' || how === 'close' || how === 'missing'} onPress={access.sharedWork ? () => router.push({ pathname: '/fire-part', params: { kind } }) : undefined} />;
  };
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Fire safety')}</Heading>
      <View style={[styles.standing, state === 'care' && { backgroundColor: colors.lamp }]}>
        <Text style={styles.title}>{t(state === 'empty' ? 'Nothing has been written down yet' : state === 'care' ? 'Needs attention' : 'Everything is in date')}</Text>
        {counts.map((words) => <Text key={words} style={styles.count}>{words}</Text>)}
      </View>
      <Body>{t('This is what the committee has written down. It is not a fire inspection, and a building may need more than this list.')}</Body>
      <View>{fireList(extras, today).map(line)}</View>
      <ListRow label={t('What to do in a fire')} onPress={() => router.push('/safety-fire')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  standing: { backgroundColor: colors.surface, borderRadius: 18, padding: 18, gap: 6 },
  title: { fontFamily: fonts.strong, fontSize: 25, lineHeight: 35, color: colors.ink },
  count: { fontFamily: fonts.body, fontSize: 20, lineHeight: 28, color: colors.ink },
});
