import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, ListRow, Problem, Screen, TextField, UndoBar } from '@/components/ui';
import { enoughCommittee } from '@/data/setup';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

const order = { committee: 0, guard: 1, resident: 2 };
const roleName = { committee: 'Committee', guard: 'Guard', resident: 'Resident' } as const;

export default function PeopleScreen() {
  const { t } = useLanguage();
  const { setup, setupWork, setNewPerson } = useSession();
  const [find, setFind] = useState('');
  const [problem, setProblem] = useState(false);
  const [busy, setBusy] = useState(false);
  const show = useMessage();
  const { people, lastChange } = setup;
  const enough = enoughCommittee(setup);

  const words = find.trim().toLowerCase();
  const shown = people.filter((p) => `${p.name} ${p.flat ?? ''}`.toLowerCase().includes(words)).sort((a, b) => order[a.role] - order[b.role]);
  const save = async (change: () => Promise<boolean>) => {
    if (busy) return false;
    setBusy(true);
    const saved = await change();
    setBusy(false);
    if (!saved) show(t('Nestly can’t be reached. Check the internet and try again.'));
    return saved;
  };
  const agree = async () => {
    if (!enough) return setProblem(true);
    if (await save(setupWork.confirmPeople)) goBack();
  };
  const add = () => {
    setNewPerson({});
    router.push('/person-name');
  };

  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem && !enough ? t('Two people must check money. Choose one more committee member, from another flat.') : ''}</Problem>
          <Button label={t(busy ? 'Please wait' : 'These are right')} onPress={agree} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      {lastChange && (
        <UndoBar text={t(lastChange.kind === 'saved' ? '{0}: saved.' : '{0} is off the list.', lastChange.name)} onUndo={lastChange.before ? () => void save(setupWork.undo) : undefined} />
      )}
      <Heading>{t('Committee and guards')}</Heading>
      <Body>{t('Tap a name to change what they can do.')}</Body>
      <Button kind="other" label={t('Add a person')} onPress={add} />
      <TextField kind="search" label={t('Find a name or flat')} value={find} onChange={setFind} />
      <View>
        {shown.map(({ id, name, role, flat }) => (
          <ListRow key={id} label={flat ? `${name}, ${flat}` : name} note={t(roleName[role])} onPress={() => router.push({ pathname: '/person-role', params: { id } })} />
        ))}
      </View>
      {!shown.length && <Body>{t('Nobody has that name or flat.')}</Body>}
    </Screen>
  );
}
