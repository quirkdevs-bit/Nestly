import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { ChoiceCard } from '@/components/choice-card';
import { BackButton, Heading, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

export default function ProblemWhereScreen() {
  const { t } = useLanguage();
  const { person } = useSession();
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  if (!person || !kind) return <Redirect href="/problem-kind" />;
  const choose = (where: 'flat' | 'shared') => () => router.push({ pathname: '/problem-tell', params: { kind, where } });
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Where is it?')}</Heading>
      <View style={{ gap: 14 }}>
        <ChoiceCard label={t('My flat')} detail={person.flat} onPress={choose('flat')} />
        <ChoiceCard label={t('A shared place')} detail={t('Such as the stairs, gate or terrace')} onPress={choose('shared')} />
      </View>
    </Screen>
  );
}
