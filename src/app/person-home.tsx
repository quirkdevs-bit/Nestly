import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ChoiceCard } from '@/components/choice-card';
import { useMessage } from '@/components/message';
import { BackButton, Body, Heading, Screen } from '@/components/ui';
import { getPeople } from '@/data/sample';
import { homeKinds } from '@/data/setup';
import type { HomeKind } from '@/data/types';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { useOnce } from '@/use-once';

/** Owner, tenant or family. With an `id`, for a person on a new society's list; without, for the one being added. */
export default function PersonHomeScreen() {
  const { t } = useLanguage();
  const { person: me, access, setup, setupWork, newPerson, setNewPerson } = useSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const once = useOnce();
  const show = useMessage();
  const [busy, setBusy] = useState(false);
  const person = id ? setup.people.find((p) => p.id === id) : newPerson;
  if (!me || !person?.name || !person.flat || (id && !access.setup)) return <Redirect href={access.setup ? '/people' : '/residents'} />;
  // Told before a new family shares a flat with someone who has in fact left.
  const there = access.setup ? [] : getPeople(me, setup).filter((p) => p.flat === person.flat);

  const change = async (listed: string, kind: HomeKind) => {
    if (busy) return;
    setBusy(true);
    if (await setupWork.setKind(listed, kind)) return router.dismissTo('/people');
    setBusy(false);
    show(t('Nestly can’t be reached. Check the internet and try again.'));
  };

  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Is {0} the owner or a tenant?', person.name)}</Heading>
      {there.length > 0 && <Body>{t('Living in {0} now: {1}. If someone has left, move them out too.', person.flat, there.map((p) => p.name).join(', '))}</Body>}
      <View style={{ gap: 14 }}>
        {homeKinds.map(({ kind, label, detail }) => (
          <ChoiceCard
            key={kind}
            label={t(label)}
            detail={t(detail)}
            chosen={kind === person.kind}
            onPress={once(() => {
              if (id && kind === person.kind) router.dismissTo('/people');
              else if (id) void change(id, kind);
              else {
                setNewPerson((p) => ({ ...p, kind }));
                router.push('/person-phone');
              }
            })}
          />
        ))}
      </View>
    </Screen>
  );
}
