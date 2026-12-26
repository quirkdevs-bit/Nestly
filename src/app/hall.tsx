import { Redirect, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { BackButton, Body, Button, Heading, ListRow, Screen } from '@/components/ui';
import { comingBookings, isOwnBooking, hallParts, requestsToAnswer, takenTimes } from '@/data/hall';
import type { HallBooking } from '@/data/types';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';

/** When the hall is free, this flat's own requests and, for the committee, requests to answer. */
export default function HallScreen() {
  const { t, day } = useLanguage();
  const { person, extras } = useSession();
  if (!person || !extras.hall.on) return <Redirect href="/home" />;

  const today = todayIso();
  const mine = comingBookings(extras, today).filter((b) => isOwnBooking(person, b) && b.state !== 'cancelled');
  const toAnswer = requestsToAnswer(extras, person, today);
  const taken = takenTimes(extras, person, today).filter((b) => !toAnswer.some((a) => a.id === b.id));
  const { charge } = extras.hall;
  const when = (b: Pick<HallBooking, 'date' | 'part'>) => `${day(b.date)}, ${t(hallParts[b.part].label)}`;
  const open = (id: string) => router.push({ pathname: '/hall-request', params: { id } });
  const states = { asked: t('Waiting for an answer'), booked: t('Booked'), refused: t('Not possible'), cancelled: t('Cancelled') };

  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Community hall')}</Heading>
      <Body>{charge ? t('One booking costs {0}.', formatRupees(charge)) : t('Booking is free.')}</Body>
      <Button label={t('Ask for a day')} onPress={() => router.push('/hall-day')} />
      {toAnswer.length > 0 && (
        <View>
          <Text role="heading" style={styles.title}>{t('Requests to answer')}</Text>
          {toAnswer.map((b) => <ListRow key={b.id} label={when(b)} note={b.flat} onPress={() => open(b.id)} />)}
        </View>
      )}
      {mine.length > 0 && (
        <View>
          <Text role="heading" style={styles.title}>{t('Your requests')}</Text>
          {mine.map((b) => <ListRow key={b.id} label={when(b)} note={states[b.state]} onPress={() => open(b.id)} />)}
        </View>
      )}
      <View>
        <Text role="heading" style={styles.title}>{t('Already taken')}</Text>
        {taken.map((b) =>
          person.committee ? (
            <ListRow key={b.id} label={when(b)} note={states[b.state]} onPress={() => open(b.id)} />
          ) : (
            <View key={b.id} style={styles.row}>
              <Text style={styles.when}>{when(b)}</Text>
              <Text style={styles.state}>{b.state === 'booked' ? t('Booked') : t('Asked for')}</Text>
            </View>
          ),
        )}
        {!taken.length && <Body>{t('No other flat has asked for the hall.')}</Body>}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.strong, fontSize: 21, lineHeight: 29, color: colors.ink, paddingBottom: 8 },
  row: { minHeight: 60, borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 14, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  when: { flexGrow: 1, fontFamily: fonts.medium, fontSize: 20, lineHeight: 28, color: colors.ink },
  state: { fontFamily: fonts.body, fontSize: 18, lineHeight: 26, color: colors.muted },
});
