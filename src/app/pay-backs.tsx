import { router } from 'expo-router';
import { View } from 'react-native';

import { BackButton, Body, Heading, ListRow, Screen } from '@/components/ui';
import { heldCredits } from '@/data/credits';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees } from '@/i18n/translate';
import { useSession } from '@/session';

/** Credit of people who moved out. Only the committee sees whose it is. */
export default function PayBacksScreen() {
  const { t } = useLanguage();
  const { person, extras } = useSession();
  if (!person) return null;
  const held = heldCredits(extras, person);
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Money to pay back')}</Heading>
      <Body>{held.length ? t('These people paid too much before they moved out.') : t('There is nothing to pay back.')}</Body>
      <View>
        {held.map(({ id, name, flat, amount, paidBack }) => (
          <ListRow key={id} label={`${name}, ${flat}`} note={paidBack ? t('Paid back') : formatRupees(amount)} onPress={() => router.push({ pathname: '/pay-back', params: { id } })} />
        ))}
      </View>
    </Screen>
  );
}
