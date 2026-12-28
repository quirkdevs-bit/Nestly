import { router } from 'expo-router';
import { View } from 'react-native';

import { Body, ListRow } from '@/components/ui';
import { comingBookings, isOwnBooking } from '@/data/hall';
import { useLanguage } from '@/i18n/language';
import { formatRupees, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';

/** What this home still has open in Nestly, before they leave. `whole`: nobody stays behind to use it. */
export function ToSettle({ whole }: { whole: boolean }) {
  const { t } = useLanguage();
  const { person, home, payment, parcels, helpers, extras } = useSession();
  if (!person || !home) return null;
  const bookings = whole ? comingBookings(extras, todayIso()).filter((b) => isOwnBooking(person, b) && (b.state === 'asked' || b.state === 'booked')) : [];
  const help = whole ? helpers : [];
  const checking = payment === 'paid' || payment === 'unsure';
  const names = (list: { name: string }[]) => list.map((one) => one.name).join(', ');
  return (
    <View style={{ gap: 10 }}>
      <Body style={{ color: colors.ink, fontFamily: fonts.strong }}>{t('Before you leave')}</Body>
      <View>
        {home.due && <ListRow label={t('Maintenance')} note={checking ? t('Being checked') : t('{0} due', formatRupees(home.due.amount))} onPress={() => router.push('/pay')} />}
        {parcels.length > 0 && <ListRow label={t('Parcels at the gate')} note={names(parcels)} onPress={() => router.push('/parcels')} />}
        {help.length > 0 && <ListRow label={t('Daily help')} note={names(help)} onPress={() => router.push('/helpers')} />}
        {bookings.length > 0 && <ListRow label={t('Community hall')} note={t(bookings.some((b) => b.state === 'booked') ? 'Booked' : 'Waiting for an answer')} onPress={() => router.push('/hall')} />}
      </View>
      {help.length > 0 && <Body>{t('Take daily help off your list, so that the guard no longer expects them for your home.')}</Body>}
      {home.credit > 0 && <Body>{t(whole ? 'You have paid {0} too much. The society pays it back after you leave.' : 'You have paid {0} too much. If someone stays who lived here then, it stays with the flat.', formatRupees(home.credit))}</Body>}
      <Body>{t('Give back any keys, cards or stickers that belong to the society.')}</Body>
    </View>
  );
}
