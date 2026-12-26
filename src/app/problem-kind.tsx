import { router } from 'expo-router';
import { View } from 'react-native';

import { BackButton, Choice, Heading, Screen } from '@/components/ui';
import { problemKinds } from '@/data/problems';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';

export default function ProblemKindScreen() {
  const { t } = useLanguage();
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('What is broken?')}</Heading>
      <View style={{ gap: 14 }}>
        {problemKinds.map((kind) => (
          // A lift is always shared, so there is no need to ask where.
          <Choice
            key={kind}
            label={t(kind)}
            onPress={() => router.push(kind === 'The lift' ? { pathname: '/problem-tell', params: { kind, where: 'shared' } } : { pathname: '/problem-where', params: { kind } })}
          />
        ))}
      </View>
    </Screen>
  );
}
