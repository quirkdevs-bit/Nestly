import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { BackButton, Body, Button, Footer, Heading, Problem, Screen, TextField } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

/** Written, read once more, then sent to every flat. */
export default function NoticeWriteScreen() {
  const { t } = useLanguage();
  const { person, shared } = useSession();
  const [step, setStep] = useState<'write' | 'read' | 'sent'>('write');
  const [words, setWords] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const once = useOnce();
  if (!person) return null;

  if (step === 'sent') {
    return (
      <Screen footer={<Footer><Button label={t('Done')} onPress={once(() => router.dismissTo('/notices'))} /></Footer>}>
        <View style={{ height: 40 }} />
        <Heading style={{ fontSize: 40, lineHeight: 52 }}>{t('Your notice has gone out')}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('Every flat will see it on their home screen.')}</Body>
      </Screen>
    );
  }

  if (step === 'read') {
    const send = once(async () => {
      if (busy) return;
      setBusy(true);
      setProblem('');
      const sent = await shared.sendNotice(words);
      setBusy(false);
      if (sent) setStep('sent');
      else setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
    });
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{problem}</Problem>
            <Button big label={t(busy ? 'Please wait' : 'Send to every flat')} onPress={send} />
          </Footer>
        }>
        <BackButton
          label={t('Change it')}
          onPress={() => {
            if (busy) return;
            setStep('write');
            setProblem('');
          }}
        />
        <Heading>{t('Is this right?')}</Heading>
        <Body style={{ fontSize: 24, lineHeight: 35, color: colors.ink }}>{words.trim()}</Body>
      </Screen>
    );
  }

  const next = once(() => (words.trim() ? setStep('read') : setProblem(t('Write the notice first.'))));
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t('Next')} onPress={next} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('What should everyone know?')}</Heading>
      <Body>{`${t('It goes out in the language you write.')} ${t('Write the date, not “tomorrow”.')}`}</Body>
      <TextField
        kind="note"
        label={t('Your notice')}
        value={words}
        onChange={(text) => {
          setWords(text);
          setProblem('');
        }}
      />
    </Screen>
  );
}
