import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ChoiceCard } from '@/components/choice-card';
import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Heading, Screen } from '@/components/ui';
import { homeKinds } from '@/data/setup';
import type { ListedPerson, Role } from '@/data/types';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

const roles = [
  { role: 'resident', label: 'Resident', detail: 'Their own flat' },
  { role: 'committee', label: 'Committee', detail: 'Their own flat and all committee work' },
  { role: 'guard', label: 'Guard', detail: 'Only the gate' },
] as const;

/** What someone can do in the app. With an `id`, for a person on a new society's list; without, for the one being added. */
export default function PersonRoleScreen() {
  const { t } = useLanguage();
  const { person: me, access, setup, setupWork, newPerson, setNewPerson } = useSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const once = useOnce();
  const show = useMessage();
  const [saving, setSaving] = useState<ListedPerson | null>(null); // As they were, so the page stays until the answer is known.
  const list = access.setup ? '/people' : '/residents';
  const listed = saving ?? setup.people.find((p) => p.id === id);
  const name = id ? listed?.name : newPerson.name;
  if (!name || (id && !access.setup)) return <Redirect href={list} />;

  const toList = () => router.dismissTo(list);
  const save = async (who: ListedPerson, change: () => Promise<boolean>) => {
    if (saving) return;
    setSaving(who);
    if (await change()) return toList();
    setSaving(null);
    show(t('Nestly can’t be reached. Check the internet and try again.'));
  };
  const choose = (role: Role) =>
    once(() => {
      if (listed) {
        if (role !== 'guard' && role !== listed.role) void save(listed, () => setupWork.setRole(listed.id, role));
        else toList();
      } else {
        setNewPerson({ name, role });
        router.push(role === 'guard' ? '/person-pin' : '/person-flat');
      }
    });
  const remove = once(() => listed && void save(listed, () => setupWork.remove(listed.id)));

  // A resident has a flat and a guard does not, so one can't be turned into the other. Guards are added only during setup so far.
  const offered = roles.filter(({ role }) => (listed ? (listed.role === 'guard') === (role === 'guard') : access.setup || role !== 'guard'));
  const first = !!id && id === me?.id;
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{name}</Heading>
      {listed?.flat && <Body style={styles.facts}>{`${listed.flat}\n${listed.phone!.slice(0, 5)} ${listed.phone!.slice(5)}\n${t(homeKinds.find((k) => k.kind === listed.kind)!.label)}`}</Body>}
      {listed?.flat && <Button kind="other" label={t('Change owner or tenant')} onPress={() => router.push({ pathname: '/person-home', params: { id: listed.id } })} />}
      {listed?.role === 'guard' && <Button kind="other" label={t('Give a new secret number')} onPress={() => router.push({ pathname: '/person-pin', params: { id: listed.id } })} />}
      {first ? (
        <Body>{t('You stay on the committee while you set up.')}</Body>
      ) : (
        <>
          <Body>{t('What should they see in the app?')}</Body>
          <View style={{ gap: 14 }}>
            {offered.map(({ role, label, detail }) => (
              <ChoiceCard key={role} label={t(label)} detail={t(detail)} chosen={role === listed?.role} onPress={choose(role)} />
            ))}
          </View>
          {listed && (
            <View style={{ marginTop: 'auto', paddingTop: 20 }}>
              <Button kind="other" label={t(saving ? 'Please wait' : 'Take off the list')} onPress={remove} />
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  facts: { fontSize: 22, lineHeight: 31, color: colors.ink },
});
