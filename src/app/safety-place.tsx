import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { BackButton, Body, Button, Choice, Heading, Problem, Screen, TextField } from '@/components/ui';
import { canBeWhole, safetyKinds, WHOLE } from '@/data/safety';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';

export default function SafetyPlaceScreen() {
  const { t } = useLanguage();
  const { kind, from } = useLocalSearchParams<{ kind?: string; from?: string }>();
  const [place, setPlace] = useState('');
  const [problem, setProblem] = useState('');
  const known = safetyKinds.find((k) => k === kind);
  if (!known) return <Redirect href="/safety" />;
  const whole = canBeWhole(known);
  const go = (where: string) => router.push({ pathname: '/safety-date', params: { kind: known, place: where, from } });
  const next = () => {
    if (!place.trim()) return setProblem(t('Write where it is.'));
    go(place.trim());
  };
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t(whole ? 'Which part is it for?' : 'Where is it?')}</Heading>
      <Body>{t(known)}</Body>
      {whole && <Choice label={t(WHOLE)} onPress={() => go(WHOLE)} />}
      <TextField
        label={t(whole ? 'Or only one part, such as Block A' : 'Place, such as the block and floor')}
        value={place}
        onChange={(text) => {
          setPlace(text);
          setProblem('');
        }}
        onDone={next}
      />
      <Problem>{problem}</Problem>
      <Button label={t('Next')} onPress={next} />
    </Screen>
  );
}
