import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { Amounts } from '@/components/amounts';
import { StatementLines } from '@/components/statement-lines';
import { BackButton, Body, Button, Heading, Screen } from '@/components/ui';
import { accountMonths } from '@/data/expenses';
import { findStatement, lastDay } from '@/data/statements';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors } from '@/theme';

/** One published month. It never changes. */
export default function StatementScreen() {
  const { t, day, month: monthName } = useLanguage();
  const { extras } = useSession();
  const { month = '' } = useLocalSearchParams<{ month: string }>();
  const statement = findStatement(extras, month);
  if (!statement) return <Redirect href="/statements" />;
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{`${monthName(month)} ${month.slice(0, 4)}`}</Heading>
      <Body style={{ color: colors.ink }}>{t('In the bank on {0}', day(lastDay(month)))}</Body>
      <Heading role="none" style={{ fontSize: 40, lineHeight: 52 }}>{formatRupees(statement.closing)}</Heading>
      <StatementLines statement={statement} />
      {!!statement.kinds.length && (
        <>
          <Heading style={{ fontSize: 26, lineHeight: 36 }}>{t('Where the money went')}</Heading>
          <Amounts parts={statement.kinds.map(({ kind, amount }) => ({ label: t(kind), amount }))} />
        </>
      )}
      {accountMonths(todayIso()).includes(month) && <Button kind="other" label={t('See the bills')} onPress={() => router.push({ pathname: '/accounts', params: { month } })} />}
      <Body>{`${t('Published by {0} on {1}', statement.by, day(statement.on))}\n${t('It cannot be changed. A later correction shows in the next statement.')}`}</Body>
    </Screen>
  );
}
