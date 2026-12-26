import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { Text } from '@/components/text';
import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import type { ExpectedGuest } from '@/data/types';
import { isToday, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useOnce } from '@/use-once';
import { useWhatsApp } from '@/use-whatsapp';

export default function GuestPassScreen() {
  const { t, day } = useLanguage();
  const { person, societyName, guests, cancelGuest } = useSession();
  const { code } = useLocalSearchParams<{ code: string }>();
  const show = useMessage();
  const whatsApp = useWhatsApp();
  const once = useOnce();
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState('');
  const [cancelling, setCancelling] = useState<ExpectedGuest | null>(null); // The page stays until the answer is known.
  const guest = cancelling ?? guests.find((g) => g.code === code && isToday(g.madeAt));
  if (!guest) return <Redirect href="/home" />;

  if (asking) {
    const keep = () => {
      if (cancelling) return;
      setProblem('');
      setAsking(false);
    };
    const cancel = once(async () => {
      if (cancelling) return;
      setCancelling(guest);
      setProblem('');
      const result = await cancelGuest(guest.id);
      if (result === 'away') {
        setCancelling(null);
        return setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
      }
      show(t(result === 'saved' ? 'The code for {0} is cancelled.' : 'The code for {0} was already used or cancelled.', guest.name));
      router.dismissTo('/home');
    });
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{problem}</Problem>
            <Button label={t(cancelling ? 'Please wait' : 'Yes, cancel it')} onPress={cancel} />
            <Button kind="other" label={t('No, keep it')} onPress={keep} />
          </Footer>
        }>
        <BackButton onPress={keep} />
        <Heading>{t('Cancel the code for {0}?', guest.name)}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('The guard will not let anyone in with it.')}</Body>
      </Screen>
    );
  }

  const send = () =>
    whatsApp(t('WhatsApp opens with the code ready to send.'), [
      `${guest.name}, ${t('your gate code for {0} is {1}.', `${person?.flat}, ${societyName}`, `${guest.code.slice(0, 3)} ${guest.code.slice(3)}`)}`,
      t('Tell it to the guard at the gate. It works once, on {0} only.', day(todayIso())),
    ]);
  return (
    <Screen
      footer={
        <Footer>
          <Button big label={t('Send it on WhatsApp')} onPress={send} />
          <Button kind="other" label={t('Done')} onPress={() => router.dismissTo('/home')} />
          <Button kind="other" label={t('Cancel this code')} onPress={once(() => setAsking(true))} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('A code for {0}', guest.name)}</Heading>
      <Text aria-label={guest.code.split('').join(' ')} style={styles.code}>
        {`${guest.code.slice(0, 3)} ${guest.code.slice(3)}`}
      </Text>
      <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('They tell this code to the guard and walk in. It works once, today only.')}</Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  code: { fontFamily: fonts.heading, fontSize: 64, lineHeight: 84, color: colors.ink, backgroundColor: colors.lamp, borderRadius: 22, overflow: 'hidden', paddingVertical: 18, textAlign: 'center' },
});
