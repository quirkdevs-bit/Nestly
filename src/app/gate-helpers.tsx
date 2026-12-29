import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { useMessage } from '@/components/message';
import { PersonRow } from '@/components/person-row';
import { BackButton, Body, Button, Footer, Heading, Screen, TextField, UndoBar } from '@/components/ui';
import { findHelpers } from '@/data/helpers';
import type { GateHelper, HelperSaid } from '@/data/types';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { isToday } from '@/i18n/translate';
import { useSession } from '@/session';
import { useOnce } from '@/use-once';

/** A list this short needs no search. */
const SHORT = 6;

/** People who come most days. A flat has said yes to them, so one tap lets them in. The first time, they are asked whether they work for that flat. */
export default function GateHelpersScreen() {
  const { t, when, clock } = useLanguage();
  const { gateWork } = useSession();
  const { helpers, readHelpers, helperCame, undoCame, helperLeft } = gateWork;
  const show = useMessage();
  const once = useOnce(); // The button changes to "Left" under the guard's finger.
  const [find, setFind] = useState('');
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ name: string; visit: string | null; did: 'came' | 'left' | 'no'; said: HelperSaid } | null>(null);
  /** The one at the gate, and what they have said so far. Nothing is saved until the last answer. */
  const [asking, setAsking] = useState<{ helper: GateHelper; said: HelperSaid } | null>(null);
  useFocusEffect(useCallback(() => void readHelpers(), [readHelpers]));

  const away = () => show(t('Nestly can’t be reached. Check the internet and try again.'));
  /** One change at a time, or a slow answer could be taken for the next person's. */
  const one = (work: () => Promise<void>) =>
    once(async () => {
      if (busy) return;
      setBusy(true);
      await work();
      setBusy(false);
    });
  const save = async ({ helperId, name }: GateHelper, said: HelperSaid) => {
    setLast(null);
    const result = await helperCame(helperId, said);
    if (result === 'away') return away();
    setAsking(null);
    if (result === 'gone') return show(t('No flat has {0} on its list now. Use New visitor.', name));
    setLast(result === 'none' ? { name, visit: null, did: 'no', said } : { name, visit: result.id, did: 'came', said });
    setFind('');
  };
  const came = (helper: GateHelper) => (helper.ask.length ? once(() => setAsking({ helper, said: {} })) : one(() => save(helper, {})));
  const left = (name: string, visit: string) =>
    one(async () => {
      setLast(null);
      if (!(await helperLeft(visit, true))) return away();
      setLast({ name, visit, did: 'left', said: {} });
      setFind('');
    });
  const undo = one(async () => {
    if (!last) return;
    if (await (last.did === 'left' ? helperLeft(last.visit!, false) : undoCame(last.visit, last.said))) setLast(null);
    else away();
  });

  if (asking) {
    const { helper, said } = asking;
    const { name, ask } = helper;
    const now = ask.find(({ id }) => !(id in said)) ?? ask[ask.length - 1]; // The last one stays while it is saved.
    const answer = (yes: boolean) =>
      one(async () => {
        const next = { ...said, [now.id]: yes };
        if (Object.keys(next).length < ask.length) setAsking({ helper, said: next });
        else await save(helper, next);
      });
    return (
      <Screen
        footer={
          <Footer>
            <Button big label={t(busy ? 'Please wait' : 'Yes, they do')} onPress={answer(true)} />
            <Button big kind="other" label={t('No, they do not')} onPress={answer(false)} />
          </Footer>
        }>
        <BackButton onPress={() => !busy && setAsking(null)} />
        <Body>{name}</Body>
        <Heading>{t('Ask them: do you work for {0}?', now.flat)}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('Tell them that {0} will see when they come and go.', now.flat)}</Body>
      </Screen>
    );
  }

  const shown = helpers && findHelpers(helpers, find);
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Daily help')}</Heading>
      {last && <UndoBar text={last.did === 'came' ? t('{0} has come in.', last.name) : last.did === 'no' ? t('{0} is not daily help here. Use New visitor.', last.name) : t('{0} has left.', last.name)} onUndo={undo} />}
      {!!helpers && helpers.length > SHORT && <TextField kind="search" label={t('Find a name or flat')} value={find} onChange={setFind} />}
      {!shown ? (
        <Body>{t('Please wait')}</Body>
      ) : !helpers?.length ? (
        <Body>{t('No flat has added anyone yet. Residents do this in their own app.')}</Body>
      ) : !shown.length ? (
        <Body>{t('Nobody has that name or flat.')}</Body>
      ) : (
        <View>
          {shown.map((helper) => {
            const { helperId, name, kind, flats, inside } = helper;
            return (
              <PersonRow
                key={helperId}
                title={name}
                detail={inside ? (isToday(inside.came) ? t('{0}, came {1}', flats.join(', '), clock(inside.came)) : t('{0}, {1}', flats.join(', '), when(inside.came))) : t('{0}, {1}', t(kind), flats.join(', '))}
                action={t(inside ? 'Left' : 'Came')}
                spoken={inside ? t('Record that {0} has left', name) : t('Record that {0} has come', name)}
                main={!inside}
                onPress={inside ? left(name, inside.visit) : came(helper)}
              />
            );
          })}
        </View>
      )}
    </Screen>
  );
}
