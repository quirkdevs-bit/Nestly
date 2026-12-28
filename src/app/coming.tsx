import { Redirect, router } from 'expo-router';

import { BackButton, Body, Choice, Heading, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

/** A guest gets a code. A delivery or a cab has none, so the guard knows it by its company or number. */
export default function ComingScreen() {
  const { t } = useLanguage();
  const { person } = useSession();
  if (person?.livesElsewhere) return <Redirect href="/home" />;
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Who is coming today?')}</Heading>
      <Body>{t('Tell us now, and the guard does not need to ask you when they come.')}</Body>
      <Choice label={t('Guest')} onPress={() => router.push('/guest-name')} />
      <Choice label={t('Delivery')} onPress={() => router.push('/coming-company')} />
      <Choice label={t('Cab')} onPress={() => router.push('/coming-cab')} />
    </Screen>
  );
}
