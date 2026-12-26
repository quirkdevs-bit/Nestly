import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Amounts } from '@/components/amounts';
import { Text } from '@/components/text';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { accountMonths, spentIn } from '@/data/expenses';
import { reported, reportPage } from '@/expense-report';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { sharePage } from '@/share-page';
import { colors, fonts } from '@/theme';
import { useOnce } from '@/use-once';

/** Everything spent in one month, to read here or to send as a PDF. */
export default function ExpenseReportScreen() {
  const { t, day, month: monthName } = useLanguage();
  const { extras, societyName } = useSession();
  const { month = '' } = useLocalSearchParams<{ month: string }>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const once = useOnce();
  const today = todayIso();
  if (!accountMonths(today).includes(month)) return <Redirect href="/accounts" />;

  const { amount, kinds } = spentIn(extras, month);
  const expenses = reported(kinds);
  const title = t('Expenses in {0}', `${monthName(month)} ${month.slice(0, 4)}`);
  const what = (e: (typeof expenses)[number]) => e.words || t(e.kind);
  const detail = (e: (typeof expenses)[number]) => `${day(e.paidOn)}${e.bill ? '' : `. ${t('No bill')}`}`;

  const share = once(async () => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    const page = reportPage({
      society: societyName,
      title,
      total: { what: t('Money spent'), detail: '', amount: formatRupees(amount) },
      kinds: kinds.filter((k) => k.amount).map((k) => ({ what: t(k.kind), detail: '', amount: formatRupees(k.amount) })),
      each: t('Each expense'),
      expenses: expenses.map((e) => ({ what: what(e), detail: detail(e), amount: formatRupees(e.amount) })),
      made: t('Report made on {0}', `${day(today)} ${today.slice(0, 4)}`),
    });
    const done = await sharePage(page, `${societyName} expenses ${month}`);
    setBusy(false);
    if (!done) setProblem(t('The report could not be made. Please try again.'));
  });

  return (
    <Screen
      footer={
        amount > 0 && (
          <Footer>
            <Problem>{problem}</Problem>
            <Button big label={t(busy ? 'Please wait' : 'Send or print the report')} onPress={share} />
          </Footer>
        )
      }>
      <BackButton onPress={goBack} />
      <Heading>{title}</Heading>
      <Heading role="none" style={{ fontSize: 40, lineHeight: 52 }}>{formatRupees(amount)}</Heading>
      {month === today.slice(0, 7) && <Body>{t('This month is not over, so more may be added.')}</Body>}
      {amount > 0 ? (
        <>
          <Amounts parts={kinds.filter((k) => k.amount).map((k) => ({ label: t(k.kind), amount: k.amount }))} />
          <Text role="heading" style={styles.title}>{t('Each expense')}</Text>
          <View>
            {expenses.map((e) => (
              <View key={e.id} style={styles.row}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.what}>{what(e)}</Text>
                  <Text style={styles.detail}>{detail(e)}</Text>
                </View>
                <Text style={styles.amount}>{formatRupees(e.amount)}</Text>
              </View>
            ))}
          </View>
        </>
      ) : (
        <Body>{t('No expenses have been added for this month.')}</Body>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.strong, fontSize: 24, lineHeight: 33, color: colors.ink },
  row: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  what: { fontFamily: fonts.medium, fontSize: 21, lineHeight: 29, color: colors.ink },
  detail: { fontFamily: fonts.body, fontSize: 18, lineHeight: 26, color: colors.muted },
  amount: { fontFamily: fonts.strong, fontSize: 21, lineHeight: 29, color: colors.ink },
});
