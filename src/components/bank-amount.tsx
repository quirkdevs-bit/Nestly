import { useState } from 'react';

import { NumberEntry } from '@/components/keypad';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { useLanguage } from '@/i18n/language';
import { formatRupees } from '@/i18n/translate';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

type Props = { from: string; /** What the flat said it paid, or what was written before. */ said: number; /** What the flat owes, when it is known. */ owed?: number; onBack: () => void; /** What went wrong, or nothing. */ onAmount: (amount: number) => Promise<string | void> };

/** The bank shows another amount than the flat reported. */
export function BankAmount({ from, said, owed, onBack, onAmount }: Props) {
  const { t } = useLanguage();
  const [amount, setAmount] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const once = useOnce();
  const left = Number(amount) && owed !== undefined ? owed - Number(amount) : 0;
  const use = once(async () => {
    if (busy) return;
    if (!Number(amount)) return setProblem(t('Please write the amount.'));
    setBusy(true);
    setProblem('');
    const wrong = await onAmount(Number(amount));
    setBusy(false);
    if (wrong) setProblem(wrong);
  });
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t(busy ? 'Please wait' : 'Use this amount')} onPress={use} />
        </Footer>
      }>
      <BackButton onPress={() => !busy && onBack()} />
      <Heading>{t('How much reached the bank?')}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{`${from}\n${t('Not {0}', formatRupees(said))}`}</Body>
      {/* Above the keys: below them it would hide under the button on a small phone. */}
      <Body>
        {left > 0
          ? t('Part payment. {0} will stay due.', formatRupees(left))
          : left < 0
            ? t('{0} more than is due. It will count for the next bill.', formatRupees(-left))
            : Number(amount)
              ? formatRupees(Number(amount))
              : t('Amount in rupees')}
      </Body>
      <NumberEntry
        value={amount}
        length={7}
        onChange={(next) => {
          if (busy) return;
          setAmount(next);
          setProblem('');
        }}
      />
    </Screen>
  );
}
