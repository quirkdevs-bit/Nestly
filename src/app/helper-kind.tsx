import { Redirect, router } from 'expo-router';
import { View } from 'react-native';

import { BackButton, Body, Choice, Heading, Screen } from '@/components/ui';
import { helperKinds } from '@/data/helpers';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

export default function HelperKindScreen() {
  const { t } = useLanguage();
  const { person, helpers } = useSession();
  if (person?.livesElsewhere) return <Redirect href="/home" />;
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Who comes to help you?')}</Heading>
      {!helpers.length && <Body>{t('Add people who come most days. The guard lets them in without asking you each time.')}</Body>}
      <View style={{ gap: 14 }}>
        {helperKinds.map((kind) => (
          <Choice key={kind} label={t(kind)} onPress={() => router.push({ pathname: '/helper-name', params: { kind } })} />
        ))}
      </View>
    </Screen>
  );
}
