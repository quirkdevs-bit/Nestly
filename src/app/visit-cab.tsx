import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { NumberEntry } from '@/components/keypad';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

/** The flat knows its cab by this number, and may have said beforehand to let it in. */
export default function VisitCabScreen() {
  const { t } = useLanguage();
  const { draft, setDraft } = useSession();
  const [plate, setPlate] = useState(draft.plate ?? '');
  const [problem, setProblem] = useState('');
  if (!draft.flat || draft.reason !== 'Cab') return <Redirect href="/gate" />;
  const go = (number: string | null) => {
    setDraft((d) => ({ ...d, plate: number }));
    router.push('/visit-name');
  };
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t('Next')} onPress={() => (plate.length === 4 ? go(plate) : setProblem(t('The number needs 4 digits.')))} />
          <Button kind="other" label={t('I can’t read it')} onPress={() => go(null)} />
        </Footer>
      }>
      <BackButton onPress={() => router.dismissTo('/visit-why')} />
      <Body>{t('{0}, {1}', draft.flat, t(draft.reason))}</Body>
      <Heading>{t('What are the last 4 digits on its number plate?')}</Heading>
      <NumberEntry
        value={plate}
        length={4}
        onChange={(next) => {
          setPlate(next);
          setProblem('');
        }}
      />
    </Screen>
  );
}
