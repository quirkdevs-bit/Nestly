import { router } from 'expo-router';
import { View } from 'react-native';

import { BackButton, Body, Heading, ListRow, Screen } from '@/components/ui';
import { openMoves } from '@/data/moving';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { todayIso } from '@/i18n/translate';
import { useSession } from '@/session';

/** Homes and people who have said that they are leaving, for the committee. */
export default function MoveOutsScreen() {
  const { t, day } = useLanguage();
  const { person, extras } = useSession();
  if (!person) return null;
  const moves = openMoves(extras, person);
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Moving out')}</Heading>
      <Body>{moves.length ? t('Confirm each one once they have left.') : t('Nobody has said that they are leaving.')}</Body>
      <View>
        {moves.map(({ id, name, flat, whole, lastDay }) => (
          <ListRow key={id} label={whole ? t('Everyone in {0}', flat) : `${name}, ${flat}`} note={lastDay <= todayIso() ? t('To confirm') : t('Last day: {0}', day(lastDay))} onPress={() => router.push({ pathname: '/move-out', params: { id } })} />
        ))}
      </View>
    </Screen>
  );
}
