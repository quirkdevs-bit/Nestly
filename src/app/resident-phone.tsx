import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { NumberEntry } from '@/components/keypad';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { canChangePhone, getGatePhones, getPeople, looksLikeMobile, phoneTaken, someoneCanAgree } from '@/data/sample';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useOnce } from '@/use-once';

/** A new number for someone on the list or a gate, read back before it is sent: with a wrong one they could not sign in. All but one's own wait for a second member. */
export default function ResidentPhoneScreen() {
  const { t } = useLanguage();
  const { person, online, setup, shared, signOut } = useSession();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const [phone, setPhone] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<'type' | 'check' | 'done'>('type');
  const once = useOnce();
  const listed = person && getPeople(person, setup).find((p) => p.id === id);
  const gate = person && getGatePhones(person, setup).find((g) => g.id === id);
  if (!person || !(gate || (listed && (busy || canChangePhone(person, setup, id))))) return <Redirect href="/residents" />;
  const name = gate ? t('Gate {0}', gate.number) : listed!.name;
  const own = id === person.id;
  const shown = `${phone.slice(0, 5)}\u00a0${phone.slice(5)}`;

  if (step === 'done') {
    return (
      <Screen footer={<Footer><Button label={own ? t('Sign in again') : t('Done')} onPress={once(() => (own ? signOut() : router.dismissTo(gate ? '/guards' : '/residents')))} /></Footer>}>
        <View style={{ height: 40 }} />
        <Heading style={{ fontSize: 40, lineHeight: 52 }}>{own ? t('Your number is changed') : t('{0} keeps the old number for now', name)}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{own ? t('Sign in with {0} from now on.', shown) : someoneCanAgree(setup, person, person.id) ? t('Another committee member, from another flat, must agree first.') : t('Nobody else on the committee can agree. Call the Nestly team.')}</Body>
        {!own && <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('If the old phone is lost, sign it out now.')}</Body>}
        {!own && <Button kind="other" label={t(gate ? 'This phone is lost' : 'Their phone is lost')} onPress={once(() => router.push({ pathname: '/lost-phone', params: gate ? { gate: id } : { id } }))} />}
      </Screen>
    );
  }

  if (step === 'check') {
    const save = once(async () => {
      if (busy) return;
      setBusy(true);
      setProblem('');
      const saved = await (gate ? shared.changeGatePhone : shared.changePhone)(id, phone);
      setBusy(false);
      if (saved === 'saved' || saved === 'asked') return setStep('done');
      if (saved === 'phone') setStep('type');
      setProblem(saved === 'phone' ? t('This number is already on the list.') : saved === 'taken' ? t('Their number can’t be changed now. Look at their page again.') : t('Nestly can’t be reached. Check the internet and try again.'));
    });
    const again = () => {
      if (busy) return;
      setProblem('');
      setStep('type');
    };
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{problem}</Problem>
            <Button label={t(busy ? 'Please wait' : 'Yes, change it')} onPress={save} />
            <Button kind="other" label={t('No, type it again')} onPress={again} />
          </Footer>
        }>
        <BackButton onPress={again} />
        <Heading>{own ? t('Is this your new number?') : t('Is this {0}’s new number?', name)}</Heading>
        <Body style={{ fontFamily: fonts.strong, fontSize: 30, lineHeight: 42, color: colors.ink }}>{shown}</Body>
        <Body style={{ color: colors.ink }}>{own ? t('The old number stops working at once.') : t('The old number stops working when another member agrees.')}</Body>
        {!gate && <Body>{own ? t('You will have to sign in again.') : t('Make sure it is really them who asked. Speak to them first.')}</Body>}
      </Screen>
    );
  }

  const next = () => {
    if (phone.length !== 10) setProblem(t('The phone number needs 10 digits.'));
    else if (!looksLikeMobile(phone)) setProblem(t('This number is not right.'));
    else if (phoneTaken(phone, setup, online)) setProblem(t('This number is already on the list.'));
    else setStep('check');
  };
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t('Next')} onPress={next} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{own ? t('What is your new phone number?') : t('What is {0}’s new phone number?', name)}</Heading>
      <NumberEntry
        value={phone}
        length={10}
        group={5}
        onChange={(value) => {
          setPhone(value);
          setProblem('');
        }}
      />
    </Screen>
  );
}
