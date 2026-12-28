import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { useMessage } from '@/components/message';
import { ToSettle } from '@/components/to-settle';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { ownMove } from '@/data/moving';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

/** What this home has told the committee about leaving. Until the committee confirms it, nothing changes and it can be taken back. */
export default function MovingScreen() {
  const { t, day } = useLanguage();
  const { person, extras, shared } = useSession();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const show = useMessage();
  const once = useOnce();
  const move = person && ownMove(extras, person);
  if (!person || person.livesElsewhere) return <Redirect href="/home" />;
  if (!move) return <Redirect href={busy ? '/home' : '/moving-who'} />;

  const mine = move.person === person.id;
  const date = `${day(move.lastDay)} ${move.lastDay.slice(0, 4)}`;
  if (asking) {
    const cancel = once(async () => {
      if (busy) return;
      setBusy(true);
      setFailed(false);
      const saved = await shared.cancelMove(move.id);
      if (!saved) {
        setBusy(false);
        return setFailed(true);
      }
      show(t('The committee is told that nobody is moving out.'));
      router.dismissTo('/home');
    });
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{failed ? t('Nestly can’t be reached. Check the internet and try again.') : ''}</Problem>
            <Button label={t(busy ? 'Please wait' : 'Yes, take it back')} onPress={cancel} />
            <Button kind="other" label={t('No, leave it as it is')} onPress={once(() => setAsking(false))} />
          </Footer>
        }>
        <BackButton onPress={() => setAsking(false)} />
        <Heading>{t('Not moving out after all?')}</Heading>
        <Body style={{ color: colors.ink }}>{t('You can tell the committee again at any time.')}</Body>
      </Screen>
    );
  }
  return (
    <Screen
      footer={
        <Footer>
          <Button kind="other" label={t('We are not moving out')} onPress={once(() => setAsking(true))} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{move.whole ? t('Everyone in {0} is moving out', move.flat) : mine ? t('You are moving out') : t('{0} is moving out', move.name)}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{t('Last day: {0}', date)}</Body>
      <Body style={{ color: colors.ink }}>{t('The committee knows. Nestly stays open until they confirm it, on that day or later.')}</Body>
      {move.payTo && <Body style={{ color: colors.ink }}>{t('Money the society owes you goes to {0}.', move.payTo)}</Body>}
      {(mine || move.whole) && <ToSettle whole={move.whole} />}
    </Screen>
  );
}
