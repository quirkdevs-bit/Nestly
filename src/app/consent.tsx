import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { PrivacyPage } from '@/components/privacy-page';
import { Body, Button, Footer, Heading, LanguageButton, Problem, Screen } from '@/components/ui';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

/** Asked once after signing in, and again when the page changes. Nothing else opens before the answer. */
export default function ConsentScreen() {
  const { t, language } = useLanguage();
  const { privacy, gateWork, signOut } = useSession();
  const once = useOnce();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const guard = privacy.who === 'guard';
  const yes = once(async () => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    const saved = await privacy.agree(language);
    setBusy(false);
    if (!saved) setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
  });
  return (
    <Screen
      scene={
        <View style={{ height: 64 }}>
          <LanguageButton onPress={() => router.push('/language')} />
        </View>
      }
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t(busy ? 'Please wait' : 'I agree')} onPress={yes} />
          <Button kind="other" label={t(guard ? 'No, end my shift' : 'No, sign out')} onPress={once(() => (guard ? gateWork.endShift() : signOut()))} />
        </Footer>
      }>
      <Heading>{t(privacy.changed ? 'This page has changed' : 'Before you start')}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{t('This is what Nestly keeps about you. Read it, or ask someone to read it to you.')}</Body>
      <PrivacyPage who={privacy.who} />
      <Body style={{ fontSize: 20, lineHeight: 30, color: colors.ink, marginTop: 10 }}>{t('By agreeing you also say that you are 18 or older.')}</Body>
    </Screen>
  );
}
