import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { BackButton, Body, Button, Heading, Problem, Screen, TextField } from '@/components/ui';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

export default function VisitNameScreen() {
  const { t } = useLanguage();
  const { draft, setDraft } = useSession();
  const [name, setName] = useState(draft.name ?? '');
  const [problem, setProblem] = useState('');
  if (!draft.flat || !draft.reason) return <Redirect href="/gate" />;

  const next = () => {
    if (!name.trim()) return setProblem(t('Write the visitor’s name.'));
    setDraft((d) => ({ ...d, name: name.trim() }));
    router.push('/visit-phone');
  };

  return (
    <Screen>
      <BackButton onPress={() => router.dismissTo('/visit-why')} />
      <Body>{t('{0}, {1}', draft.flat, t(draft.reason))}</Body>
      <Heading>{t('Who is it?')}</Heading>
      <TextField
        label={t('Name')}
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
