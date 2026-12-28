import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { NumberEntry } from '@/components/keypad';
import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { placeOf, readLabelDate, safetyKinds } from '@/data/safety';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useOnce } from '@/use-once';

/** The next date for a safety check. With an `id`, for one that was just done; without, for one being added. */
export default function SafetyDateScreen() {
  const { t, day } = useLanguage();
  const { person, extras, shared } = useSession();
  const show = useMessage();
  const { id, kind, place, from } = useLocalSearchParams<{ id?: string; kind?: string; place?: string; from?: string }>();
  const [digits, setDigits] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const once = useOnce();

  const listed = extras.safety.find((s) => s.id === id);
  const known = listed?.kind ?? safetyKinds.find((k) => k === kind);
  const where = listed?.place ?? place;
  if (!person || !known || !where) return <Redirect href="/safety" />;

  const dueOn = readLabelDate(digits);
  const save = once(async () => {
    if (!dueOn || busy) return;
    setBusy(true);
    const saved = listed ? await shared.renewSafety(listed.id, dueOn) : (await shared.addSafety({ kind: known, place: where, dueOn })) ? 'saved' : 'away';
    setBusy(false);
    if (saved === 'away') return setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
    show(saved === 'gone' ? t('Someone has taken this off the list.') : t('{0}: saved.', t(known)));
    router.dismissTo(from === 'fire' ? '/fire' : '/safety');
  });
  const next = () => {
    if (!dueOn) return setProblem(t('Write the day, month and year, 8 digits in all.'));
    // A new item may already be late, and is then alerted at once. A renewed one can't be.
    if (listed && dueOn <= todayIso()) return setProblem(t('The new date must be after today.'));
    save();
  };

  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t(busy ? 'Please wait' : 'Save the date')} onPress={next} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t(known === 'Fire certificate' ? 'Until which day is it valid?' : 'Next due date')}</Heading>
      <Body>{`${t(known)}, ${placeOf(t, where)}`}</Body>
      {known === 'Fire certificate' && <Body>{t('The last day printed on it.')}</Body>}
      <Body style={{ color: colors.ink, fontFamily: fonts.strong }}>
        {dueOn ? `${day(dueOn)} ${dueOn.slice(0, 4)}` : t('Day, month, year: {0}', '05 01 2028')}
      </Body>
      <NumberEntry
        value={digits}
        length={8}
        group={[2, 4]}
        onChange={(value) => {
          setDigits(value);
          setProblem('');
        }}
      />
    </Screen>
  );
}
