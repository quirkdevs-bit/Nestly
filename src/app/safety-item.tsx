import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { dueText, placeOf, safetyState, warnDays } from '@/data/safety';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useOnce } from '@/use-once';

export default function SafetyItemScreen() {
  const { t, day } = useLanguage();
  const { person, extras, shared } = useSession();
  const { id, from } = useLocalSearchParams<{ id?: string; from?: string }>();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const once = useOnce();
  const item = extras.safety.find((s) => s.id === id);
  if (!person || !item) return <Redirect href={from === 'fire' ? '/fire' : '/safety'} />;

  const date = (iso: string) => `${day(iso)} ${iso.slice(0, 4)}`;
  const state = safetyState(item, todayIso());
  const remove = once(async () => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    const removed = await shared.removeSafety(item.id);
    setBusy(false);
    if (removed) router.dismissTo(from === 'fire' ? '/fire' : '/safety');
    else setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
  });
  return (
    <Screen
      footer={
        <Footer>
          {sure ? (
            <>
              <Body style={{ color: colors.ink }}>{t('Take it off the list? Nobody will be alerted about it again.')}</Body>
              <Problem>{problem}</Problem>
              <Button label={t(busy ? 'Please wait' : 'Yes, take it off')} onPress={remove} />
              <Button kind="other" label={t('No, keep it')} onPress={() => setSure(false)} />
            </>
          ) : (
            <>
              <Button label={t(item.kind === 'Fire certificate' ? 'We have a new one. Write its last day' : 'It is done. Write the new date')} onPress={() => router.push({ pathname: '/safety-date', params: { id: item.id, from } })} />
              <Button kind="other" label={t('Take off the list')} onPress={once(() => setSure(true))} />
            </>
          )}
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t(item.kind)}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{placeOf(t, item.place)}</Body>
      <Body style={{ fontFamily: fonts.strong, fontSize: 24, lineHeight: 34, color: state === 'fine' ? colors.ink : colors.clay }}>
        {dueText(t, item, todayIso(), date(item.dueOn))}
      </Body>
      {item.renewed && <Body>{t('Last done on {0}, written by {1}', date(item.renewed.on), item.renewed.by)}</Body>}
      <Body>{t('The whole committee is alerted {0} days before the date, and until the new date is written.', warnDays(item.kind))}</Body>
    </Screen>
  );
}
