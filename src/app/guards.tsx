import { router } from 'expo-router';
import { View } from 'react-native';

import { BackButton, Body, Button, Heading, ListRow, Screen } from '@/components/ui';
import { getGuards } from '@/data/sample';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

/** The guards of an open society. During setup, people.tsx does this job. */
export default function GuardsScreen() {
  const { t } = useLanguage();
  const { person, setup, setNewPerson, privacy } = useSession();
  if (!person) return null;
  const guards = getGuards(person, setup);
  const add = () => {
    setNewPerson({ role: 'guard' });
    router.push('/person-name');
  };
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Guards')}</Heading>
      <Body>{t('They start a shift on the gate phone with their own secret number.')}</Body>
      <Button kind="other" label={t('Add a guard')} onPress={add} />
      <View>
        {guards.map(({ id, name, onDuty }) => (
          <ListRow key={id} label={name} note={privacy.stopped(id) ? t('Stopped using Nestly') : onDuty ? t('At the gate now') : undefined} onPress={() => router.push({ pathname: '/guard', params: { id } })} />
        ))}
      </View>
      {!guards.length && <Body>{t('There are no guards yet. Nobody can use the gate phone.')}</Body>}
    </Screen>
  );
}
