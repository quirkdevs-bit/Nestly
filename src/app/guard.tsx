import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { getGuards } from '@/data/sample';
import type { ListedPerson } from '@/data/types';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

/** One guard: a new secret number, or off the list for good. */
export default function GuardScreen() {
  const { t, day } = useLanguage();
  const { person, setup, shared, privacy } = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState('');
  const [removing, setRemoving] = useState<ListedPerson | null>(null); // The page stays until the answer is known.
  const show = useMessage();
  const once = useOnce();
  if (!person) return null;
  const guards = getGuards(person, setup);
  const guard = removing ?? guards.find((g) => g.id === id);
  if (!guard) return <Redirect href="/guards" />;

  if (asking) {
    const remove = once(async () => {
      if (removing) return;
      setRemoving(guard);
      setProblem('');
      if (await shared.removeGuard(guard.id)) {
        show(t('{0} is off the list.', guard.name));
        return router.dismissTo('/guards');
      }
      setRemoving(null);
      setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
    });
    const keep = () => {
      if (removing) return;
      setProblem('');
      setAsking(false);
    };
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{problem}</Problem>
            <Button label={t(removing ? 'Please wait' : 'Yes, take them off')} onPress={remove} />
            <Button kind="other" label={t('No, they stay on it')} onPress={keep} />
          </Footer>
        }>
        <BackButton onPress={keep} />
        <Heading>{t('Take {0} off the list?', guard.name)}</Heading>
        <Body style={{ color: colors.ink }}>{t(guard.onDuty ? 'They are at the gate now. Their shift ends at once.' : 'They can no longer start a shift.')}</Body>
        {guards.length === 1 && <Body style={{ color: colors.ink }}>{t('They are the only guard. Nobody else can use the gate phone.')}</Body>}
        <Body style={{ color: colors.ink }}>{t('To come back, they must be added again with a new secret number.')}</Body>
      </Screen>
    );
  }

  const stopped = privacy.stopped(guard.id);
  return (
    <Screen
      footer={
        <Footer>
          <Button kind="other" label={t('Give a new secret number')} onPress={once(() => router.push({ pathname: '/person-pin', params: { id: guard.id } }))} />
          <Button kind="other" label={t('Take off the list')} onPress={once(() => setAsking(true))} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{guard.name}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{t('Guard')}</Body>
      {stopped && <Body>{t('They stopped agreeing to the privacy page on {0}. Ask them whether to take them off the list.', day(stopped.slice(0, 10)))}</Body>}
      {guard.onDuty && <Body>{t('At the gate now')}</Body>}
      <Body>{t('If they forget their secret number, give them a new one.')}</Body>
    </Screen>
  );
}
