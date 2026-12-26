import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ChoiceCard } from '@/components/choice-card';
import { BackButton, Body, Heading, Screen } from '@/components/ui';
import { canAskFor, hallParts, isFree } from '@/data/hall';
import type { HallPart } from '@/data/types';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { todayIso } from '@/i18n/translate';
import { useSession } from '@/session';

export default function HallTimeScreen() {
  const { t, day, clock } = useLanguage();
  const { extras } = useSession();
  const { date = '' } = useLocalSearchParams<{ date: string }>();
  if (!extras.hall.on || !canAskFor(date, todayIso())) return <Redirect href="/hall" />;
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('What time?')}</Heading>
      <Body>{day(date)}</Body>
      <View style={styles.list}>
        {(Object.keys(hallParts) as HallPart[]).map((part) => {
          const { label, from, to } = hallParts[part];
          const free = isFree(extras, date, part);
          return (
            <ChoiceCard
              key={part}
              label={t(label)}
              detail={free ? t('{0} to {1}', clock(`${date}T${from}`), clock(`${date}T${to}`)) : t('Taken')}
              disabled={!free}
              onPress={() => router.push({ pathname: '/hall-why', params: { date, part } })}
            />
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ list: { gap: 14 } });
