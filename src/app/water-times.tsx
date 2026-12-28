import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useMessage } from '@/components/message';
import { PersonRow } from '@/components/person-row';
import { BackButton, Body, Button, Footer, Heading, Screen, UndoBar } from '@/components/ui';
import type { WaterTime } from '@/data/types';
import { byTime } from '@/data/water';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { useOnce } from '@/use-once';

/** The committee's list of when water usually comes. */
export default function WaterTimesScreen() {
  const { t, clock } = useLanguage();
  const { extras, shared } = useSession();
  const show = useMessage();
  const once = useOnce(); // The next time moves up under the finger.
  const [busy, setBusy] = useState(false);
  const [removed, setRemoved] = useState<WaterTime | null>(null);
  const times = byTime(extras.water.times);
  const words = ({ from, to }: WaterTime) => t('{0} to {1}', clock(`T${from}`), clock(`T${to}`));
  const one = (work: () => Promise<boolean>) =>
    once(async () => {
      if (busy) return;
      setBusy(true);
      if (!(await work())) show(t('Nestly can’t be reached. Check the internet and try again.'));
      setBusy(false);
    });
  const remove = (time: WaterTime) =>
    one(async () => {
      const done = await shared.removeWaterTime(time.id);
      if (done) setRemoved(time);
      return done;
    });
  const undo = one(async () => {
    const done = !removed || (await shared.addWaterTime({ from: removed.from, to: removed.to })) !== 'away';
    if (done) setRemoved(null);
    return done;
  });
  /** Undo goes: the old time could run into the new one. */
  const add = () => {
    setRemoved(null);
    router.push('/water-time');
  };
  return (
    <Screen
      footer={
        <Footer>
          <Button label={t(times.length ? 'Add another time' : 'Add a time')} onPress={add} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('When does water usually come?')}</Heading>
      <Body>{t('The same every day. If a day will be different, send a notice.')}</Body>
      {removed && <UndoBar text={t('{0} is taken off.', words(removed))} onUndo={undo} />}
      {times.length ? (
        <View>
          {times.map((time) => (
            <PersonRow key={time.id} title={words(time)} detail={t('Every day')} action={t('Take off')} spoken={t('Take off {0}', words(time))} onPress={remove(time)} />
          ))}
        </View>
      ) : (
        <Body>{t('No times yet. Residents and the gate see nothing about water until you add one.')}</Body>
      )}
    </Screen>
  );
}
