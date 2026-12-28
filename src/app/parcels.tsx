import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useMessage } from '@/components/message';
import { PersonRow } from '@/components/person-row';
import { BackButton, Body, CallBar, Heading, Screen, UndoBar } from '@/components/ui';
import type { Parcel } from '@/data/types';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { useCall } from '@/use-call';
import { useOnce } from '@/use-once';

/** Parcels the guard keeps for this home. */
export default function ParcelsScreen() {
  const { t, when } = useLanguage();
  const { parcels, collectParcel } = useSession();
  const show = useMessage();
  const call = useCall();
  const once = useOnce(); // The next parcel moves up under the finger.
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<Parcel | null>(null);
  const collect = (parcel: Parcel, collected: boolean) =>
    once(async () => {
      if (busy) return;
      setBusy(true);
      const saved = await collectParcel(parcel, collected);
      setBusy(false);
      if (saved) setLast(collected ? parcel : null);
      else show(t('Nestly can’t be reached. Check the internet and try again.'));
    });
  return (
    <Screen footer={<CallBar calls={[{ label: t('Call the guard'), onPress: () => call('guard') }]} />}>
      <BackButton onPress={() => router.dismissTo('/home')} />
      <Heading>{t('Parcels at the gate')}</Heading>
      <Body>{parcels.length ? t('The guard is keeping them for you. Collect them when you can.') : t('No parcel is waiting for you.')}</Body>
      {last && <UndoBar text={t('Collected: {0}', last.name)} onUndo={collect(last, false)} />}
      <View>
        {parcels.map((parcel) => (
          <PersonRow key={parcel.id} title={t('Brought by {0}', parcel.name)} detail={parcel.company ? t('{0}, {1}', t(parcel.company), when(parcel.at)) : when(parcel.at)} action={t('I have it')} spoken={t('I have the parcel {0} brought', parcel.name)} onPress={collect(parcel, true)} />
        ))}
      </View>
    </Screen>
  );
}
