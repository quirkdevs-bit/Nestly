import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useMessage } from '@/components/message';
import { NumberEntry } from '@/components/keypad';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen, UndoBar } from '@/components/ui';
import { listedNow, newFlats, oldDuesFor } from '@/data/setup';
import { useLanguage } from '@/i18n/language';
import { formatRupees } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

/** What each flat owed before Nestly, checked one at a time before the first bills. */
export default function OldDuesScreen() {
  const { t } = useLanguage();
  const { person, setup, setupWork, flats } = useSession();
  const [last, setLast] = useState<{ flat: string; before: number } | null>(null);
  const [amount, setAmount] = useState<string | null>(null); // Set while a wrong amount is being corrected.
  const [problem, setProblem] = useState('');
  const [sending, setSending] = useState<(typeof setup.oldDues)[number] | null>(null); // It stays on the screen until the answer is known.
  const show = useMessage();
  const once = useOnce(); // The next flat looks much like the last.
  if (!person) return null;

  const queue = oldDuesFor(setup, person);
  const due = sending ?? queue[0];
  const leave = () => router.dismissTo('/committee');
  const save = (value: number) =>
    once(async () => {
      if (sending) return;
      setSending(due);
      setProblem('');
      const saved = await setupWork.checkOldDue(due.flat, value);
      setSending(null);
      if (saved === 'away') return setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
      if (saved === 'taken') show(t('Someone else has already answered this one.'));
      setLast(saved === 'saved' ? { flat: due.flat, before: due.amount } : null);
      setAmount(null);
    });
  const undo = async () => {
    if (!last || sending) return;
    const undone = await setupWork.undoOldDue(last.flat, last.before);
    if (undone === 'away') return show(t('Nestly can’t be reached. Check the internet and try again.'));
    if (undone === 'taken') show(t('Someone else has already answered this one.'));
    setLast(null);
  };
  const saved = last && setup.oldDues.find((d) => d.flat === last.flat);
  const undoBar = saved && <UndoBar text={`${saved.flat}: ${t('{0} due', formatRupees(saved.amount))}`} onUndo={undo} />;

  if (!due) {
    const own = setup.oldDues.some((d) => !d.checkedBy);
    return (
      <Screen footer={<Footer><Button label={t('Done')} onPress={leave} /></Footer>}>
        {undoBar}
        <View style={{ height: 40 }} />
        <Heading style={{ fontSize: 40, lineHeight: 52 }}>{t('Old dues are checked')}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>
          {own ? t('Your own flat has an old due. Someone else must check it.') : t('The other {0} flats start with nothing due.', (flats ?? newFlats).length - setup.oldDues.length)}
        </Body>
      </Screen>
    );
  }

  const name = listedNow(setup).find((p) => p.flat === due.flat || p.otherFlats?.includes(due.flat))?.name;
  const who = name ? t('{0}, {1}', due.flat, name) : due.flat;

  if (amount !== null) {
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{problem}</Problem>
            <Button label={t(sending ? 'Please wait' : 'Use this amount')} onPress={amount ? save(Number(amount)) : () => setProblem(t('Please write the amount.'))} />
          </Footer>
        }>
        <BackButton onPress={() => {
            if (sending) return;
            setProblem('');
            setAmount(null);
          }} />
        <Heading>{t('How much did this flat owe?')}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{who}</Body>
        <Body>{t('Amount in rupees')}</Body>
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

  return (
    <Screen
      key={due.flat}
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button big label={t(sending ? 'Please wait' : 'Yes, it is right')} onPress={save(due.amount)} />
          <Button
            kind="other"
            label={t('No, change it')}
            onPress={() => {
              if (sending) return;
              setLast(null);
              setProblem('');
              setAmount('');
            }}
          />
        </Footer>
      }>
      <BackButton label={t('Stop for now')} onPress={leave} />
      {undoBar}
      <Body>{queue.length <= 1 ? t('1 old due to check') : t('{0} old dues to check', queue.length)}</Body>
      <Heading>{t('Did this flat owe this before Nestly?')}</Heading>
      <Heading role="none" style={{ fontSize: 60, lineHeight: 76 }}>{formatRupees(due.amount)}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{who}</Body>
    </Screen>
  );
}
