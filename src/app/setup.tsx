import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { HomeScene } from '@/components/scenes';
import { Body, Button, Footer, Heading, LanguageButton, ListRow, Problem, Screen } from '@/components/ui';
import { allChecked, newFlats } from '@/data/setup';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { useWhatsApp } from '@/use-whatsapp';

/** The first person of a new society checks three things, then opens the app to everyone. */
export default function SetupScreen() {
  const { t } = useLanguage();
  const { person, setup, setupWork, societyName, flats } = useSession();
  const whatsApp = useWhatsApp();
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  if (!person) return null;

  if (setup.open) {
    const tellAll = () =>
      whatsApp(t('WhatsApp opens with a message for the society’s group.'), [
        t('{0} now uses Nestly.', societyName),
        t('Pay maintenance, answer visitors at the gate and read notices on your phone.'),
        t('Ask the committee how to get the app. Then sign in with the phone number you gave them.'),
      ]);
    return (
      <Screen
        footer={
          <Footer>
            <Button big label={t('Tell everyone on WhatsApp')} onPress={tellAll} />
            {/* The layout opens home once this is done. */}
            <Button kind="other" label={t('Done')} onPress={setupWork.finish} />
          </Footer>
        }>
        <View style={{ height: 40 }} />
        <Heading style={{ fontSize: 40, lineHeight: 52 }}>{t('{0} is ready', societyName)}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>
          {t('People can now sign in with their phone numbers. Before the first bill, another committee member must confirm the UPI ID.')}
        </Body>
      </Screen>
    );
  }

  const ready = allChecked(setup);
  const open = async () => {
    if (busy) return;
    if (!ready) return setProblem(t('Please check all three first.'));
    setBusy(true);
    setProblem('');
    const saved = await setupWork.open();
    setBusy(false);
    if (!saved) setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
  };
  const note = (done: boolean, text: string) => (done ? t('Checked') : text);
  return (
    <Screen
      scene={
        <View>
          <HomeScene label={t('Your building, with your window lit')} />
          <LanguageButton onPress={() => router.push('/me')} />
        </View>
      }>
      <Heading>{t('Welcome, {0}', person.name)}</Heading>
      <Body>{t('Check three things. Then everyone at {0} can sign in.', societyName)}</Body>
      <View>
        <ListRow label={t('Flats')} note={note(setup.flatsOk, t('{0} flats', (flats ?? newFlats).length))} onPress={() => router.push('/setup-flats')} />
        <ListRow label={t('Where residents pay')} note={setup.upi?.id ?? t('UPI ID')} onPress={() => router.push('/upi')} />
        <ListRow label={t('Committee and guards')} note={note(setup.peopleOk, t('To be checked'))} onPress={() => router.push('/people')} />
      </View>
      <Problem>{problem}</Problem>
      <Button kind={ready ? 'main' : 'other'} label={t(busy ? 'Please wait' : 'Open Nestly to everyone')} onPress={open} />
    </Screen>
  );
}
