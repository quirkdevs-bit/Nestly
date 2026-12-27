import { useState } from 'react';

import { useMessage } from '@/components/message';
import { PrivacyPage } from '@/components/privacy-page';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

/** The same page to read again, and the way to stop agreeing. */
export default function PrivacyScreen() {
  const { t, day } = useLanguage();
  const { privacy } = useSession();
  const show = useMessage();
  const once = useOnce();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const guard = privacy.who === 'guard';

  if (asking) {
    const keep = () => {
      if (busy) return;
      setProblem('');
      setAsking(false);
    };
    const stop = once(async () => {
      if (busy) return;
      setBusy(true);
      setProblem('');
      const stopped = await privacy.stop();
      setBusy(false);
      if (stopped) show(t('You no longer agree. Nestly is closed for you.'));
      else setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
    });
    const big = { fontSize: 22, lineHeight: 31, color: colors.ink };
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{problem}</Problem>
            <Button label={t(busy ? 'Please wait' : 'Yes, close Nestly for me')} onPress={stop} />
            <Button kind="other" label={t('No, keep using Nestly')} onPress={keep} />
          </Footer>
        }>
        <BackButton onPress={keep} />
        <Heading>{t('Stop agreeing?')}</Heading>
        <Body style={big}>{t(guard ? 'Your shift ends, and you cannot start another until you agree again.' : 'You will be signed out. Your alerts and your family member’s number will be erased.')}</Body>
        <Body style={big}>{t('The committee will see this. To have the rest erased, ask them.')}</Body>
        <Body style={big}>{t('You can come back at any time by agreeing again.')}</Body>
      </Screen>
    );
  }
  return (
    <Screen
      footer={
        <Footer>
          <Button kind="other" label={t('I no longer agree')} onPress={once(() => setAsking(true))} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('Privacy')}</Heading>
      {privacy.agreed && <Body>{t('You agreed on {0}.', `${day(privacy.agreed.at.slice(0, 10))} ${privacy.agreed.at.slice(0, 4)}`)}</Body>}
      <PrivacyPage who={privacy.who} />
    </Screen>
  );
}
