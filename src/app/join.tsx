import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { joinAsksToAnswer } from '@/data/sample';
import { homeKinds } from '@/data/setup';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

/** The second yes. One request at a time, for a committee member who did not ask for it. */
export default function JoinScreen() {
  const { t, day } = useLanguage();
  const { person, setup, shared } = useSession();
  const [done, setDone] = useState<{ name: string; yes: boolean } | null>(null);
  /** The one being answered. It stays on the screen until the answer is saved. */
  const [sending, setSending] = useState<ReturnType<typeof joinAsksToAnswer>[number] | null>(null);
  const [failed, setFailed] = useState(false);
  const show = useMessage();
  const once = useOnce();
  if (!person) return null;
  const ask = sending ?? joinAsksToAnswer(setup, person)[0];

  if (done) {
    return (
      <Screen
        footer={
          <Footer>
            {ask && <Button label={t('Next')} onPress={once(() => setDone(null))} />}
            <Button kind={ask ? 'other' : 'main'} label={t('Done')} onPress={once(() => router.dismissTo('/work'))} />
          </Footer>
        }>
        <View style={{ height: 40 }} />
        <Heading style={{ fontSize: 40, lineHeight: 52 }}>{done.yes ? t('{0} is on the committee', done.name) : t('{0} stays a resident', done.name)}</Heading>
        {done.yes && <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('They can do committee work from now on.')}</Body>}
      </Screen>
    );
  }
  if (!ask) return <Redirect href="/work" />;

  const { who, by, on } = ask;
  const answer = (yes: boolean) =>
    once(async () => {
      if (sending) return;
      setSending(ask);
      setFailed(false);
      const saved = await shared.answerJoin(who.id, yes);
      setSending(null);
      if (saved === 'saved') setDone({ name: who.name, yes });
      else if (saved === 'taken') show(t('Someone else has already answered this one.'));
      else setFailed(true);
    });
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{failed ? t('Nestly can’t be reached. Check the internet and try again.') : ''}</Problem>
          <Button label={t(sending ? 'Please wait' : 'Yes, they should join')} onPress={answer(true)} />
          <Button kind="other" label={t('No, they should not')} onPress={answer(false)} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('Should {0} join the committee?', who.name)}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{`${who.flat}\n${who.phone!.slice(0, 5)} ${who.phone!.slice(5)}\n${t(homeKinds.find((k) => k.kind === who.kind)!.label)}`}</Body>
      <Body style={{ color: colors.ink }}>{t('{0} asked for this on {1}.', by.name, day(on.slice(0, 10)))}</Body>
      <Body>{t('They will see what every flat owes and check payments. Say yes only if you know them and this is their number.')}</Body>
    </Screen>
  );
}
