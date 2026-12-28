import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { BackButton, Body, Button, Heading, ListRow, Screen, TextField } from '@/components/ui';
import { listAsks } from '@/data/list-asks';
import { getPeople } from '@/data/sample';
import { homeKinds } from '@/data/setup';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

/** Everyone living in an open society. During setup, people.tsx does this job. */
export default function ResidentsScreen() {
  const { t } = useLanguage();
  const { person, setup, setNewPerson, privacy } = useSession();
  const [find, setFind] = useState('');
  if (!person) return null;
  const words = find.trim().toLowerCase();
  const shown = getPeople(person, setup).filter((p) => `${p.name} ${p.flat}`.toLowerCase().includes(words));
  const waiting = listAsks(setup, person).filter((a) => a.what === 'home');
  const add = () => {
    setNewPerson({});
    router.push('/person-name');
  };
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('People')}</Heading>
      <Body>{t('Tap a name to make a change.')}</Body>
      <Button kind="other" label={t('Add a person')} onPress={add} />
      {waiting.length > 0 && (
        <View>
          {waiting.map(({ id, name, flat }) => (
            <ListRow key={id} label={`${name}, ${flat}`} note={t('Waiting for another member’s yes')} onPress={() => router.push({ pathname: '/second-yes', params: { id } })} />
          ))}
        </View>
      )}
      <TextField kind="search" label={t('Find a name or flat')} value={find} onChange={setFind} />
      <View>
        {shown.map(({ id, name, flat, role, kind }) => (
          <ListRow
            key={id}
            label={`${name}, ${flat}`}
            note={privacy.stopped(id) ? t('Stopped using Nestly') : role === 'committee' ? t('Committee') : t(homeKinds.find((k) => k.kind === kind)!.label)}
            onPress={() => router.push({ pathname: '/resident', params: { id } })}
          />
        ))}
      </View>
      {!shown.length && <Body>{t('Nobody has that name or flat.')}</Body>}
    </Screen>
  );
}
