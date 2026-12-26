import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';

import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

/** Asks before the phone does, so that the phone's own question comes as no surprise. */
export default function AlertsScreen() {
  const { t } = useLanguage();
  const { person, alerts } = useSession();
  const sound = t(person?.livesElsewhere ? 'Your phone will make a sound, even when Nestly is closed.' : 'Your phone will make a sound and show who it is, even when Nestly is closed.');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const goHome = () => router.dismissTo('/home');
  const notNow = () => {
    alerts.notNow();
    goHome();
  };
  if (!alerts.state) return <Redirect href="/home" />;

  if (alerts.state === 'on') {
    return (
      <Screen footer={<Footer><Button label={t('Done')} onPress={goHome} /></Footer>}>
        <Heading>{t('Alerts are on')}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{sound}</Body>
      </Screen>
    );
  }

  if (alerts.state === 'blocked') {
    return (
      <Screen
        footer={
          <Footer>
            <Button label={t('Open phone settings')} onPress={() => Linking.openSettings()} />
            <Button kind="other" label={t('Not now')} onPress={notNow} />
          </Footer>
        }>
        <BackButton onPress={goBack} />
        <Heading>{t('Alerts are turned off in your phone’s settings')}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('Open the settings and turn on notifications for Nestly. Then come back here.')}</Body>
      </Screen>
    );
  }

  const turnOn = async () => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    const result = await alerts.turnOn();
    setBusy(false);
    if (result === 'away') setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
    if (result === 'off') setProblem(t('Alerts are still off. To turn them on, choose Allow when your phone asks.'));
  };
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t(busy ? 'Please wait' : 'Yes, tell me')} onPress={turnOn} />
          <Button kind="other" label={t('Not now')} onPress={notNow} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t(person?.livesElsewhere ? 'Shall we tell you about new bills and notices?' : 'Shall we tell you when someone is at the gate?')}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31 }}>{sound}</Body>
      {!person?.livesElsewhere && <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('It also tells you about new bills and notices.')}</Body>}
      <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('If your phone asks, choose Allow.')}</Body>
    </Screen>
  );
}
