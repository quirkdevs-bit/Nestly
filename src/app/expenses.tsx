import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { BackButton, Body, Heading, ListRow, Screen } from '@/components/ui';
import { spentIn } from '@/data/expenses';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees } from '@/i18n/translate';
import { useSession } from '@/session';

/** One kind of spending in one month. */
export default function ExpensesScreen() {
  const { t, day, month: monthName } = useLanguage();
  const { extras } = useSession();
  const { month = '', kind } = useLocalSearchParams<{ month: string; kind: string }>();
  const found = spentIn(extras, month).kinds.find((k) => k.kind === kind);
  if (!found) return <Redirect href="/accounts" />;
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t(found.kind)}</Heading>
      <Body>{`${monthName(month)}, ${formatRupees(found.amount)}`}</Body>
      {found.kind === 'Credit paid back' && <Body>{t('Some people had paid too much before they moved out. The society paid it back to them.')}</Body>}
      <View>
        {found.expenses.map(({ id, words, amount, paidOn, bill, cancelled }) => (
          <ListRow
            key={id}
            label={words || day(paidOn)}
            note={cancelled ? t('Cancelled') : bill ? formatRupees(amount) : `${formatRupees(amount)}. ${t('No bill')}`}
            onPress={() => router.push({ pathname: '/expense', params: { id } })}
          />
        ))}
      </View>
    </Screen>
  );
}
