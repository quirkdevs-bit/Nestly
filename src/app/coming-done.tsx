import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import type { Expected } from '@/data/types';
import { expectedName, expectedToday } from '@/data/visits';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

/** What the guard will do with one delivery or cab, right after it is saved and later from the list. */
export default function ComingDoneScreen() {
  const { t } = useLanguage();
  const { expected, cancelExpected } = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const show = useMessage();
  const once = useOnce();
  const [cancelling, setCancelling] = useState<Expected | null>(null); // The page stays until the answer is known.
  const [problem, setProblem] = useState('');
  const one = cancelling ?? expectedToday(expected).find((e) => e.id === id);
  if (!one) return <Redirect href="/home" />;
  const cancel = once(async () => {
    if (cancelling) return;
    setCancelling(one);
    setProblem('');
    const result = await cancelExpected(one.id);
    if (result === 'away') {
      setCancelling(null);
      return setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
    }
    show(t(result === 'saved' ? 'Taken off. If it comes, the guard asks you.' : 'It has already come, or was taken off.'));
    router.dismissTo('/home');
  });
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t('Done')} onPress={() => router.dismissTo('/home')} />
          <Button kind="other" label={t(cancelling ? 'Please wait' : 'It is not coming')} onPress={cancel} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{expectedName(t, one)}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{t(one.answer === 'in' ? 'The guard will let them in without asking you.' : 'The guard will keep it at the gate for you.')}</Body>
      <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('This works once, today only.')}</Body>
    </Screen>
  );
}
