import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { BackButton, Body, Button, Heading, Problem, Screen, TextField } from '@/components/ui';
import { helperKinds } from '@/data/helpers';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';

export default function HelperNameScreen() {
  const { t } = useLanguage();
  const params = useLocalSearchParams<{ kind: string }>();
  const kind = helperKinds.find((k) => k === params.kind);
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  if (!kind) return <Redirect href="/helper-kind" />;
  const next = () => (name.trim() ? router.push({ pathname: '/helper-phone', params: { kind, name: name.trim() } }) : setProblem(t('Write their name.')));
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Body>{t(kind)}</Body>
      <Heading>{t('What is their name?')}</Heading>
      <TextField
        label={t('Their name')}
        value={name}
        onChange={(text) => {
          setName(text);
          setProblem('');
        }}
        onDone={next}
      />
      {/* Not a fixed footer: the phone's keyboard would cover it. */}
      <Problem>{problem}</Problem>
      <Button label={t('Next')} onPress={next} />
    </Screen>
  );
}
