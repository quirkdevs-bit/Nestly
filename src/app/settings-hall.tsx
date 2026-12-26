import { useState } from 'react';

import { NumberEntry } from '@/components/keypad';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { comingBookings } from '@/data/hall';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useOnce } from '@/use-once';

export default function SettingsHallScreen() {
  const { t } = useLanguage();
  const { person, extras, shared } = useSession();
  const [amount, setAmount] = useState<string | null>(null); // Set while the charge is being changed.
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const once = useOnce(); // On and off are the same button.
  if (!person) return null;
  const { on, charge } = extras.hall;

  const save = async (to: { on?: boolean; charge?: number }) => {
    if (busy) return false;
    setBusy(true);
    setProblem('');
    const saved = await shared.setHall(to);
    setBusy(false);
    if (!saved) setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
    return saved;
  };

  if (amount !== null) {
    const use = async () => {
      if (!amount) return setProblem(t('Please write the amount.'));
      if (await save({ charge: Number(amount) })) setAmount(null);
    };
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{problem}</Problem>
            <Button label={t(busy ? 'Please wait' : 'Use this amount')} onPress={use} />
          </Footer>
        }>
        <BackButton
          onPress={() => {
            setAmount(null);
            setProblem('');
          }}
        />
        <Heading>{t('What does one booking cost?')}</Heading>
        <Body>{t('Amount in rupees. Write 0 if it is free.')}</Body>
        <NumberEntry
          value={amount}
          length={6}
          onChange={(next) => {
            setAmount(next);
            setProblem('');
          }}
        />
      </Screen>
    );
  }

  const waiting = on && comingBookings(extras, todayIso()).some((b) => b.state === 'asked' || b.state === 'booked');
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          {on && (
            <Button
              label={t('Change the charge')}
              onPress={() => {
                setProblem('');
                setAmount('');
              }}
            />
          )}
          <Button kind={on ? 'other' : 'main'} label={t(busy ? 'Please wait' : on ? 'Turn it off' : 'Turn it on')} onPress={once(() => save({ on: !on }))} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('Community hall')}</Heading>
      <Body style={{ fontFamily: fonts.strong, fontSize: 24, lineHeight: 33, color: colors.ink }}>{on ? t('On') : t('Off')}</Body>
      <Body>{t('Residents see which days are free and ask to book the hall. The committee says yes or no.')}</Body>
      {on && <Body style={{ color: colors.ink }}>{charge ? t('One booking costs {0}.', formatRupees(charge)) : t('Booking is free.')}</Body>}
      {waiting && <Body>{t('There are bookings to come. If you turn this off, they are kept but nobody can see them.')}</Body>}
    </Screen>
  );
}
