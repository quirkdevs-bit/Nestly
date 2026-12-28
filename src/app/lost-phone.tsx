import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { getGatePhones, getPeople } from '@/data/sample';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

/** A lost phone is closed at once: one's own, someone else's by the committee, or a gate's. */
export default function LostPhoneScreen() {
  const { t } = useLanguage();
  const { person, setup, shared } = useSession();
  const { id, gate: gateId } = useLocalSearchParams<{ id?: string; gate?: string }>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const show = useMessage();
  const once = useOnce();
  if (!person) return null;
  const other = id && id !== person.id ? getPeople(person, setup).find((p) => p.id === id) : null;
  const gate = gateId ? getGatePhones(person, setup).find((g) => g.id === gateId) : null;
  if ((gateId && !gate) || (id && id !== person.id && !other)) return <Redirect href="/me" />;
  const { phone } = gate ?? other ?? person;
  const shown = `${phone!.slice(0, 5)}\u00a0${phone!.slice(5)}`;
  const out = once(async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const saved = await (gate ? shared.signOutGate(gate.id) : shared.signOutPhones(other?.id ?? null));
    setBusy(false);
    if (!saved) return setFailed(true);
    show(t('Signed out. The lost phone can no longer open Nestly.'));
    goBack();
  });
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{failed ? t('Nestly can’t be reached. Check the internet and try again.') : ''}</Problem>
          <Button label={t(busy ? 'Please wait' : 'Yes, sign out')} onPress={out} />
          <Button kind="other" label={t('No, not now')} onPress={once(goBack)} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{gate ? t('Sign out the phone at Gate {0}?', gate.number) : other ? t('Sign out {0}’s phones?', other.name) : t('Sign out your other phones?')}</Heading>
      <Body style={{ color: colors.ink }}>
        {gate
          ? t('Nestly closes on it at once, and the shift ends. To start again, a guard needs a code sent to {0}.', shown)
          : other
            ? t('Nestly closes at once on every phone they use. To open it again, they need a code sent to {0}.', shown)
            : t('Nestly closes at once on every phone of yours except this one.')}
      </Body>
      <Body style={{ color: colors.ink }}>{t('Ask the phone company to block the lost SIM card too. With it, someone could get a new code.')}</Body>
    </Screen>
  );
}
