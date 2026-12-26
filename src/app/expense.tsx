import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { KeptPhoto } from '@/components/kept-photo';
import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Choice, Footer, Heading, Screen } from '@/components/ui';
import { cancelReasons, findExpense } from '@/data/expenses';
import { isPublished } from '@/data/statements';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useOnce } from '@/use-once';

/** One expense and its bill, for everyone. The committee can cancel it with a reason. */
export default function ExpenseScreen() {
  const { t, day, month: monthName } = useLanguage();
  const { person, access, extras, shared } = useSession();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const show = useMessage();
  const once = useOnce();
  const expense = findExpense(extras, id);
  if (!person || !expense) return <Redirect href="/accounts" />;

  const { kind, words, amount, paidOn, bill, addedBy, addedOn, cancelled } = expense;
  if (asking) {
    return (
      <Screen footer={<Footer><Button kind="other" label={t('No, keep it')} onPress={() => setAsking(false)} /></Footer>}>
        <BackButton onPress={() => setAsking(false)} />
        <Heading>{t('Why cancel it?')}</Heading>
        <Body>{t('It stays in the list as cancelled, with your reason, and is not counted.')}</Body>
        {isPublished(extras, paidOn.slice(0, 7)) && <Body>{t('The statement for {0} is already out. This will show in the next one as a correction.', monthName(paidOn.slice(0, 7)))}</Body>}
        {cancelReasons.map((reason) => (
          <Choice
            key={reason}
            label={t(reason)}
            onPress={once(async () => {
              if (busy) return;
              setBusy(true);
              const saved = await shared.cancelExpense(id, reason);
              setBusy(false);
              if (saved === 'away') return show(t('Nestly can’t be reached. Check the internet and try again.'));
              if (saved === 'taken') show(t('Someone else has already cancelled this.'));
              setAsking(false);
            })}
          />
        ))}
      </Screen>
    );
  }
  return (
    <Screen footer={access.sharedWork && !cancelled && <Footer><Button kind="other" label={t('That was a mistake. Cancel it')} onPress={once(() => setAsking(true))} /></Footer>}>
      <BackButton onPress={goBack} />
      <Heading>{words || t(kind)}</Heading>
      <Heading role="none" style={[{ fontSize: 40, lineHeight: 52 }, !!cancelled && { textDecorationLine: 'line-through', color: colors.muted }]}>{formatRupees(amount)}</Heading>
      {cancelled && (
        <Body style={{ fontFamily: fonts.strong, color: colors.clay }}>
          {`${t('Cancelled')}. ${t(cancelled.reason)}.\n${t('{0}, {1}', cancelled.by, day(cancelled.on))}`}
        </Body>
      )}
      <Body style={{ color: colors.ink }}>{`${t('Paid on {0}', day(paidOn))}\n${t('Written by {0} on {1}', addedBy, day(addedOn))}`}</Body>
      {bill ? <KeptPhoto photo={bill} of="bills" alt={t('Photo of the bill')} /> : <Body style={{ fontFamily: fonts.strong, color: colors.ink }}>{t('No bill')}</Body>}
    </Screen>
  );
}
