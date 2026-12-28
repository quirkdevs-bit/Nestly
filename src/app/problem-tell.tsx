import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { PhotoField } from '@/components/photo-field';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen, TextField } from '@/components/ui';
import { needsWords, problemKinds } from '@/data/problems';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { useOnce } from '@/use-once';

/** Words and a photo, both optional inside a flat, then the report is sent. */
export default function ProblemTellScreen() {
  const { t } = useLanguage();
  const { person, shared } = useSession();
  const params = useLocalSearchParams<{ kind?: string; where?: string }>();
  const [words, setWords] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const once = useOnce();

  const kind = problemKinds.find((k) => k === params.kind);
  if (!person || !kind) return <Redirect href="/problem-kind" />;
  const where = params.where === 'flat' ? 'flat' : 'shared';

  if (sent) {
    return (
      <Screen footer={<Footer><Button label={t('Done')} onPress={once(() => router.dismissTo('/home'))} /></Footer>}>
        <View style={{ height: 40 }} />
        <Heading style={{ fontSize: 40, lineHeight: 52 }}>{t('We have told the committee')}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('When they answer, you will see it on your home page, under “Something is broken”.')}</Body>
      </Screen>
    );
  }

  const send = once(async () => {
    if (busy) return;
    if (needsWords({ where, words })) return setProblem(t('Write where it is.'));
    setBusy(true);
    setProblem('');
    const saved = await shared.report({ kind, where, words, photo });
    setBusy(false);
    if (saved === 'sent') setSent(true);
    else setProblem(t(saved === 'many' ? 'Your flat has sent many reports today. Send this one tomorrow, or call the committee.' : saved === 'photo' ? 'This photo can’t be sent. Take it away, or use another one.' : 'Nestly can’t be reached. Check the internet and try again.'));
  });

  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button big label={t(busy ? 'Please wait' : 'Tell the committee')} onPress={send} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('What is the trouble?')}</Heading>
      <Body>{where === 'flat' ? t('You can write, add a photo, or just send it.') : t('Say where it is. A photo helps too.')}</Body>
      <TextField
        kind="note"
        label={where === 'flat' ? t('What is wrong') : t('What is wrong, and where')}
        value={words}
        onChange={(text) => {
          setWords(text);
          setProblem('');
        }}
      />
      <PhotoField photo={photo} onChange={(next) => {
          setPhoto(next);
          setProblem('');
        }} alt={t('Photo of what is broken')} take={t('Take a photo')} />
    </Screen>
  );
}
