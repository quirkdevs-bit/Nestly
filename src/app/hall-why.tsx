import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { BackButton, Choice, Heading, Screen } from '@/components/ui';
import { hallReasons } from '@/data/hall';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

export default function HallWhyScreen() {
  const { t } = useLanguage();
  const { extras } = useSession();
  const { date, part } = useLocalSearchParams<{ date?: string; part?: string }>();
  if (!extras.hall.on || !date || !part) return <Redirect href="/hall" />;
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('What is it for?')}</Heading>
      <View style={{ gap: 14 }}>
        {hallReasons.map((reason) => (
          <Choice key={reason} label={t(reason)} onPress={() => router.push({ pathname: '/hall-ask', params: { date, part, reason } })} />
        ))}
      </View>
    </Screen>
  );
}
