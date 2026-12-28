import { Redirect, router } from 'expo-router';
import { View } from 'react-native';

import { BackButton, Body, Choice, Heading, Screen } from '@/components/ui';
import { ownMove } from '@/data/moving';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { useOnce } from '@/use-once';

/** First of three questions for someone who is leaving. */
export default function MovingWhoScreen() {
  const { t } = useLanguage();
  const { person, extras } = useSession();
  const once = useOnce();
  if (!person || person.livesElsewhere) return <Redirect href="/home" />;
  if (ownMove(extras, person)) return <Redirect href="/moving" />;
  const choose = (who: 'me' | 'all') => once(() => router.push({ pathname: '/moving-day', params: { who } }));
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Who is moving out of {0}?', person.flat)}</Heading>
      <View style={{ gap: 14 }}>
        <Choice label={t('Only me')} onPress={choose('me')} />
        <Choice label={t('Everyone at home')} onPress={choose('all')} />
      </View>
      <Body>{t('Nothing is sent yet. You see everything once more at the end.')}</Body>
    </Screen>
  );
}
