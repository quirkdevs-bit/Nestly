import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { BackButton, Body, Choice, Heading, Screen } from '@/components/ui';
import { expenseKinds } from '@/data/expenses';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees } from '@/i18n/translate';

export default function ExpenseKindScreen() {
  const { t } = useLanguage();
  const { amount } = useLocalSearchParams<{ amount?: string }>();
  if (!Number(amount)) return <Redirect href="/expense-amount" />;
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('What was it for?')}</Heading>
      <Body>{formatRupees(Number(amount))}</Body>
      <View style={{ gap: 12 }}>
        {expenseKinds.map((kind) => (
          <Choice key={kind} label={t(kind)} onPress={() => router.push({ pathname: kind === 'Something else' ? '/expense-name' : '/expense-day', params: { amount, kind } })} />
        ))}
      </View>
    </Screen>
  );
}
