import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { BackButton, Body, Button, Heading, Problem, Screen, TextField } from '@/components/ui';
import { safetyKinds } from '@/data/safety';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';

export default function SafetyPlaceScreen() {
  const { t } = useLanguage();
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const [place, setPlace] = useState('');
  const [problem, setProblem] = useState('');
  const known = safetyKinds.find((k) => k === kind);
  if (!known) return <Redirect href="/safety" />;
  const next = () => {
    if (!place.trim()) return setProblem(t('Write where it is.'));
    router.push({ pathname: '/safety-date', params: { kind: known, place: place.trim() } });
  };
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Where is it?')}</Heading>
      <Body>{t(known)}</Body>
      <TextField
        label={t('Place, such as the block and floor')}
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
