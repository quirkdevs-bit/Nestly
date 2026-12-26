import { View } from 'react-native';

import { firstDay, lastDay } from '@/data/statements';
import type { StatementDraft } from '@/data/types';
import { useLanguage } from '@/i18n/language';
import { Amounts } from './amounts';

/** How the money at the start of a month became the money at its end. */
export function StatementLines({ statement }: { statement: StatementDraft }) {
  const { t, day } = useLanguage();
  const { month, opening, received, other, correction, spent, closing } = statement;
  return (
    <View>
      <Amounts
        parts={[
          { label: t('In the bank on {0}', day(firstDay(month))), amount: opening },
          { label: t('Maintenance received'), amount: received },
          ...(other ? [{ label: t('Other money received: {0}', other.words), amount: other.amount }] : []),
          ...(correction ? [{ label: t('Corrections to earlier months'), amount: correction }] : []),
          { label: t('Money spent'), amount: -spent },
          { label: t('In the bank on {0}', day(lastDay(month))), amount: closing },
        ]}
      />
    </View>
  );
}
