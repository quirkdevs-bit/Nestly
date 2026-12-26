import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { NumberEntry } from '@/components/keypad';
import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { getGuards } from '@/data/sample';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { useOnce } from '@/use-once';

/** The number a guard writes at the gate. With an `id`, a new one for a guard on the list; without, for the one being added. */
export default function PersonPinScreen() {
  const { t } = useLanguage();
  const { person, access, setup, newPerson, setupWork, shared } = useSession();
  const show = useMessage();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [pin, setPin] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const once = useOnce(); // A double tap must not add them twice.
  const name = id ? person ? getGuards(person, setup).find((g) => g.id === id)?.name : undefined : newPerson.role === 'guard' ? newPerson.name : undefined;
  const list = access.setup ? '/people' : '/guards';
  if (!name) return <Redirect href={list} />;

  const save = once(async () => {
    setBusy(true);
    setProblem('');
    const add = async () => (access.setup ? (await setupWork.add({ name, role: 'guard', flat: null, phone: null, kind: null, pin })) === 'saved' : shared.addGuard(name, pin));
    if (await (id ? (access.setup ? setupWork.setPin : shared.setGuardPin)(id, pin) : add())) {
      if (!access.setup) show(t('{0}: saved.', name)); // The list during setup says it itself.
      return router.dismissTo(list);
    }
    setBusy(false);
    setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
  });
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t(busy ? 'Please wait' : id ? 'Use this number' : 'Add')} onPress={() => (busy ? undefined : pin.length === 4 ? save() : setProblem(t('The secret number needs 4 digits.')))} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('Choose a secret number for {0}', name)}</Heading>
      <Body>{t('They write it on the gate phone to start a shift. Tell it only to them.')}</Body>
      <NumberEntry
        value={pin}
        length={4}
        onChange={(next) => {
          setPin(next);
          setProblem('');
        }}
      />
    </Screen>
  );
}
