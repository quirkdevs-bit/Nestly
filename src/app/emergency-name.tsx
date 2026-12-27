import { router } from 'expo-router';
import { useState } from 'react';

import { BackButton, Button, Heading, Problem, Screen, TextField } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';

export default function EmergencyNameScreen() {
  const { t } = useLanguage();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  const next = () => (name.trim() ? router.push({ pathname: '/emergency-phone', params: { name: name.trim() } }) : setProblem(t('Write their name.')));
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Who in your family should we help you call?')}</Heading>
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
