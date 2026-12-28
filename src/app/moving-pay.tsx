import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { useMessage } from '@/components/message';
import { ToSettle } from '@/components/to-settle';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen, TextField } from '@/components/ui';
import { canLeaveOn } from '@/data/moving';
import { looksLikeUpi } from '@/data/setup';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

/** Where money owed to them should go, and then everything once more before the committee is told. A UPI ID only: Nestly never asks for a bank account, PIN or card. It stays on this page, so that it is never part of an address. */
export default function MovingPayScreen() {
  const { t, day } = useLanguage();
  const { person, shared } = useSession();
  const { who, on = '' } = useLocalSearchParams<{ who?: string; on?: string }>();
  const [id, setId] = useState('');
  const [problem, setProblem] = useState('');
  const [checked, setChecked] = useState<{ payTo: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const show = useMessage();
  const once = useOnce();
  if (!person || person.livesElsewhere || (who !== 'me' && who !== 'all') || !canLeaveOn(on, todayIso())) return <Redirect href="/moving-who" />;
  if (checked) {
    const { payTo } = checked;
    const whole = who === 'all';
    const send = once(async () => {
      if (busy) return;
      setBusy(true);
      setFailed(false);
      const saved = await shared.askToMove({ whole, lastDay: on, payTo });
      setBusy(false);
      if (saved === 'away') return setFailed(true);
      show(t(saved === 'taken' ? 'Someone at home has already told the committee.' : 'The committee has been told.'));
      router.dismissTo('/home');
      router.push('/moving');
    });
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{failed ? t('Nestly can’t be reached. Check the internet and try again.') : ''}</Problem>
            <Button label={t(busy ? 'Please wait' : 'Tell the committee')} onPress={send} />
          </Footer>
        }>
        <BackButton onPress={() => !busy && setChecked(null)} />
        <Heading>{t('Is this right?')}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>
          {[whole ? t('Everyone in {0} is moving out', person.flat) : t('Only you are moving out of {0}', person.flat), t('Last day: {0}', `${day(on)} ${on.slice(0, 4)}`), ...(payTo ? [t('Your UPI ID: {0}', payTo)] : [])].join('\n')}
        </Body>
        <Body style={{ color: colors.ink }}>{t('Nestly stays open until the committee confirms that you have left. Until then you can take this back.')}</Body>
        <ToSettle whole={whole} />
      </Screen>
    );
  }

  const next = once(() => {
    if (!looksLikeUpi(id.trim())) return setProblem(t('This UPI ID does not look right.'));
    setChecked({ payTo: id.trim() });
  });
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('If the society owes you money, where should it go?')}</Heading>
      <Body>{t('Only if you want to. Without it, the committee calls you.')}</Body>
      <TextField
        kind="address"
        label={t('Your UPI ID')}
        value={id}
        onChange={(text) => {
          setId(text);
          setProblem('');
        }}
        onDone={next}
      />
      {/* Not a fixed footer: the phone's keyboard would cover it. */}
      <Problem>{problem}</Problem>
      <Button label={t('Next')} onPress={next} />
      <Button kind="other" label={t('Go on without it')} onPress={once(() => setChecked({ payTo: null }))} />
      <Body>{t('Nobody from Nestly or the society needs your PIN. Never tell it to anyone.')}</Body>
    </Screen>
  );
}
