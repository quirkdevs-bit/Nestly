import { router } from 'expo-router';
import { View } from 'react-native';

import { BackButton, Choice, Heading, Screen } from '@/components/ui';
import { safetyKinds } from '@/data/safety';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';

export default function SafetyKindScreen() {
  const { t } = useLanguage();
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('What needs checking?')}</Heading>
      <View style={{ gap: 12 }}>
        {safetyKinds.map((kind) => (
          <Choice key={kind} label={t(kind)} onPress={() => router.push({ pathname: '/safety-place', params: { kind } })} />
        ))}
      </View>
    </Screen>
  );
}
