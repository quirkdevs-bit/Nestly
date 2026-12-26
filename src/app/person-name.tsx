import { router } from 'expo-router';
import { useState } from 'react';

import { BackButton, Button, Heading, Problem, Screen, TextField } from '@/components/ui';
import { getGuards } from '@/data/sample';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

export default function PersonNameScreen() {
  const { t } = useLanguage();
  const { person, access, setup, newPerson, setNewPerson } = useSession();
  // In an open society guards have their own list, and are added from there.
  const guard = !access.setup && newPerson.role === 'guard';
  const [name, setName] = useState(newPerson.name ?? '');
  const [problem, setProblem] = useState('');
  const next = () => {
    if (!name.trim()) return setProblem(t('Write their name.'));
    if (guard) {
      // The gate phone shows only names, so two that are the same could not be told apart.
      if (person && getGuards(person, setup).some((g) => g.name.toLowerCase() === name.trim().toLowerCase())) return setProblem(t('A guard with this name is on the list. Add another name to it.'));
      setNewPerson({ name: name.trim(), role: 'guard' });
      return router.push('/person-pin');
    }
    setNewPerson({ name: name.trim() });
    router.push('/person-role');
  };
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t(guard ? 'Add a guard' : 'Add a person')}</Heading>
      <TextField
        label={t('Their name')}
        value={name}
        onChange={(text) => {
          setName(text);
          setProblem('');
        }}
        onDone={next}
      />
      <Problem>{problem}</Problem>
      <Button label={t('Next')} onPress={next} />
    </Screen>
  );
}
