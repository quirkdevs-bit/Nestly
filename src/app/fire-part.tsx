import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { SafetyRow } from '@/components/safety-row';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { fireList } from '@/data/safety';
import type { SafetyItem } from '@/data/types';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { todayIso, type Phrase } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

const meaning: Partial<Record<SafetyItem['kind'], Phrase>> = {
  'Fire certificate': 'The paper from the fire service. If you are not sure whether your building needs one, ask them.',
  'Fire drill': 'Everyone practises leaving the building.',
  'Stairs and exits': 'Someone walks through them and checks that nothing is in the way.',
};

/** One part of fire safety, for the committee: what is on the list, one more, or that the building doesn't need it. */
export default function FirePartScreen() {
  const { t } = useLanguage();
  const { extras, shared } = useSession();
  const params = useLocalSearchParams<{ kind?: string }>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const once = useOnce(); // The buttons change places under the finger.
  const part = fireList(extras, todayIso()).find((p) => p.kind === params.kind);
  if (!part) return <Redirect href="/fire" />;

  const { kind, items, state } = part;
  const about = meaning[kind];
  const unneeded = state === 'notNeeded';
  const setNeeded = (needed: boolean) =>
    once(async () => {
      if (busy) return;
      setBusy(true);
      setProblem('');
      if (!(await shared.setFireNeeded(kind, needed))) setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
      setBusy(false);
    });
  const add = once(() => router.push({ pathname: '/safety-place', params: { kind, from: 'fire' } }));
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          {unneeded ? (
            <Button label={t(busy ? 'Please wait' : 'It is needed after all')} onPress={setNeeded(true)} />
          ) : (
            <>
              <Button label={t(items.length ? 'Add another' : 'Write the date')} onPress={add} />
              {!items.length && <Button kind="other" label={t(busy ? 'Please wait' : 'This building does not need it')} onPress={setNeeded(false)} />}
            </>
          )}
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t(kind)}</Heading>
      {!!about && <Body>{t(about)}</Body>}
      {unneeded ? (
        <Body style={{ color: colors.ink }}>{t('Everyone sees: “The committee says it is not needed here”.')}</Body>
      ) : items.length ? (
        <View>{items.map((item) => <SafetyRow key={item.id} item={item} from="fire" opens />)}</View>
      ) : (
        <Body>{t('Nothing written down yet')}</Body>
      )}
    </Screen>
  );
}
