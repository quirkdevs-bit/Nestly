import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { NumberEntry } from '@/components/keypad';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { looksLikeMobile, phoneTaken, someoneCanAgree } from '@/data/sample';
import { applyChecks } from '@/data/summary';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

export default function PersonPhoneScreen() {
  const { t } = useLanguage();
  const { person, access, online, checks, committee, newPerson, setup, setupWork, shared } = useSession();
  const [phone, setPhone] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);
  const once = useOnce(); // A double tap must not add them twice.
  const { name, role, flat, kind } = newPerson;
  if (!person || !name || !role || !flat || !kind) return <Redirect href={access.setup ? '/people' : '/residents'} />;

  if (asked) {
    const owed = committee ? (applyChecks(committee, checks).owing.find((o) => o.flat === flat)?.amount ?? 0) : 0;
    return (
      <Screen footer={<Footer><Button label={t('Done')} onPress={once(() => router.dismissTo('/residents'))} /></Footer>}>
        <View style={{ height: 40 }} />
        <Heading style={{ fontSize: 40, lineHeight: 52 }}>{t('{0} is not added yet', name)}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{someoneCanAgree(setup, person, person.id) ? t('Another committee member, from another flat, must agree first.') : t('Nobody else on the committee can agree. Call the Nestly team.')}</Body>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('Then they can sign in with {0}.', `${phone.slice(0, 5)}\u00a0${phone.slice(5)}`)}</Body>
        {role === 'committee' && <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('After that, the committee is asked whether they should join it.')}</Body>}
        {owed > 0 && <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('{0} already owes {1}. They will see this and be asked to pay it.', flat, formatRupees(owed))}</Body>}
      </Screen>
    );
  }

  const save = once(async () => {
    if (role !== 'guard') {
      setBusy(true);
      setProblem('');
      const saved = await (access.setup ? setupWork : { add: shared.addPerson }).add({ name, role, flat, phone, kind });
      if (saved === 'saved' && access.setup) return router.dismissTo('/people');
      setBusy(false);
      if (saved === 'saved') setAsked(true);
      else setProblem(saved === 'phone' ? t('This number is already on the list.') : t('Nestly can’t be reached. Check the internet and try again.'));
    }
  });
  const add = () => {
    if (busy) return;
    if (phone.length !== 10) setProblem(t('The phone number needs 10 digits.'));
    else if (!looksLikeMobile(phone)) setProblem(t('This number is not right.'));
    // One number is one person: it is what they sign in with.
    else if (phoneTaken(phone, setup, online)) setProblem(t('This number is already on the list.'));
    else save();
  };

  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t(busy ? 'Please wait' : 'Add')} onPress={add} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('What is {0}’s phone number?', name)}</Heading>
      <NumberEntry
        value={phone}
        length={10}
        group={5}
        onChange={(next) => {
          setPhone(next);
          setProblem('');
        }}
      />
    </Screen>
  );
}
