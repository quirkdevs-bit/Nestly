import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Amounts } from '@/components/amounts';
import { Text } from '@/components/text';
import { BackButton, Body, Button, Choice, Heading, ListRow, Screen } from '@/components/ui';
import { accountMonths, spentIn } from '@/data/expenses';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';

/** A month's money in and out. Each line leads to its bills. */
export default function AccountsScreen() {
  const { t, month: monthName } = useLanguage();
  const { person, access, extras, moneyIn } = useSession();
  const months = accountMonths(todayIso());
  const { month: asked } = useLocalSearchParams<{ month?: string }>();
  const [month, setMonth] = useState(asked && months.includes(asked) ? asked : months[2]);
  if (!person) return null;

  const { amount, kinds } = spentIn(extras, month);
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Society accounts')}</Heading>
      <View style={styles.months}>
        {months.map((m) => (
          <Choice key={m} small label={monthName(m)} chosen={m === month} style={styles.month} onPress={() => setMonth(m)} />
        ))}
      </View>
      <Amounts
        parts={[
          { label: t('Maintenance received'), amount: moneyIn(month) },
          { label: t('Money spent'), amount },
        ]}
      />
      <Body>{t('This is one month’s money, not what is in the bank.')}</Body>
      <View>
        <ListRow label={t('Expense report')} onPress={() => router.push({ pathname: '/expense-report', params: { month } })} />
        <ListRow label={t('Monthly statements')} onPress={() => router.push('/statements')} />
      </View>
      {access.sharedWork && <Button label={t('Add an expense')} onPress={() => router.push('/expense-amount')} />}
      <Text role="heading" style={styles.title}>{t('Where the money went')}</Text>
      {kinds.length ? (
        <View>
          {kinds.map(({ kind, amount: spent, expenses }) => (
            <ListRow
              key={kind}
              label={t(kind)}
              note={formatRupees(spent)}
              onPress={() => router.push(expenses.length === 1 ? { pathname: '/expense', params: { id: expenses[0].id } } : { pathname: '/expenses', params: { month, kind } })}
            />
          ))}
        </View>
      ) : (
        <Body>{t('No expenses have been added for this month.')}</Body>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  months: { flexDirection: 'row', gap: 8 },
  month: { flex: 1, minHeight: 60, paddingHorizontal: 4 },
  title: { fontFamily: fonts.strong, fontSize: 24, lineHeight: 33, color: colors.ink },
});
