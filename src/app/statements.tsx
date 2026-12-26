import { router } from 'expo-router';
import { View } from 'react-native';

import { Amounts } from '@/components/amounts';
import { BackButton, Body, Button, Heading, ListRow, Screen } from '@/components/ui';
import { firstDay, isReady, nextMonth } from '@/data/statements';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { addMonths, formatRupees, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';

/** Every published month, newest first. The committee also makes the next one here. */
export default function StatementsScreen() {
  const { t, day, month: monthName } = useLanguage();
  const { access, extras } = useSession();
  const { opening, statements } = extras.books;
  const next = nextMonth(extras);
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Monthly statements')}</Heading>
      <Body>{t('What the society had in the bank at the start and end of each month.')}</Body>
      {access.sharedWork && !opening && (
        <>
          <Body>{t('First, write how much is in the bank to begin with.')}</Body>
          <Button label={t('Write the bank balance')} onPress={() => router.push('/statement-opening')} />
        </>
      )}
      {access.sharedWork && opening && !statements.length && (
        <>
          <Amounts parts={[{ label: t('In the bank on {0}', day(firstDay(opening.month))), amount: opening.amount }]} />
          <Button kind="other" label={t('Correct this balance')} onPress={() => router.push('/statement-opening')} />
        </>
      )}
      {access.sharedWork && next && (isReady(extras, todayIso()) ? (
        <Button big label={t('Make the statement for {0}', monthName(next))} onPress={() => router.push({ pathname: '/statement-other', params: { month: next } })} />
      ) : (
        <Body>{t('You can make the statement for {0} from {1}.', monthName(next), day(firstDay(addMonths(next, 1))))}</Body>
      ))}
      {statements.length ? (
        <View>
          {[...statements].reverse().map(({ month, closing }) => (
            <ListRow key={month} label={`${monthName(month)} ${month.slice(0, 4)}`} note={formatRupees(closing)} onPress={() => router.push({ pathname: '/statement', params: { month } })} />
          ))}
        </View>
      ) : (
        !access.sharedWork && <Body>{t('The committee has not published a statement yet.')}</Body>
      )}
    </Screen>
  );
}
