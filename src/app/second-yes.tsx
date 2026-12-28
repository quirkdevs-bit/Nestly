import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { canAnswerList, listAsks, listAsksToAnswer, type OpenAsk } from '@/data/list-asks';
import { getPeople, someoneCanAgree } from '@/data/sample';
import { homeKinds } from '@/data/setup';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

const spaced = (phone: string) => `${phone.slice(0, 5)}\u00a0${phone.slice(5)}`;

/** Someone new or a new number, which waits for a second member. Whoever may answer it does so here; the others can take it back. */
export default function SecondYesScreen() {
  const { t, day } = useLanguage();
  const { person, setup, shared } = useSession();
  /** Without one, the first that this member may answer. */
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [next, setNext] = useState(false);
  const [done, setDone] = useState<{ ask: OpenAsk; yes: boolean } | null>(null);
  /** It stays on the screen until the answer is saved. */
  const [sending, setSending] = useState<OpenAsk | null>(null);
  const [problem, setProblem] = useState('');
  const show = useMessage();
  const once = useOnce();
  if (!person) return null;
  const toAnswer = listAsksToAnswer(setup, person)[0];
  const ask = sending ?? (id && !next ? listAsks(setup, person).find((a) => a.id === id) : toAnswer);
  const nameOf = ({ at, who, name }: OpenAsk) => (at ? t('Gate {0}', at.number) : (who?.name ?? name));

  if (done) {
    const { what, phone, committee } = done.ask;
    const name = nameOf(done.ask);
    const title = what === 'home' ? (done.yes ? t('{0} is added', name) : t('{0} is not added', name)) : done.yes ? t('{0} has a new number', name) : t('The number stays as it was');
    return (
      <Screen
        footer={
          <Footer>
            {toAnswer && (
              <Button
                label={t('Next')}
                onPress={once(() => {
                  setNext(true);
                  setDone(null);
                })}
              />
            )}
            <Button kind={toAnswer ? 'other' : 'main'} label={t('Done')} onPress={once(() => router.dismissTo('/work'))} />
          </Footer>
        }>
        <View style={{ height: 40 }} />
        <Heading style={{ fontSize: 40, lineHeight: 52 }}>{title}</Heading>
        {done.yes && phone && <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('They can now sign in with {0}.', spaced(phone))}</Body>}
        {done.yes && committee && <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('Now the committee is asked whether they should join it.')}</Body>}
      </Screen>
    );
  }
  if (!ask) return <Redirect href="/work" />;

  const name = nameOf(ask);
  const { what, flat, phone, kind, asker, who, at, on } = ask;
  const away = t('Nestly can’t be reached. Check the internet and try again.');
  const answer = (yes: boolean) =>
    once(async () => {
      if (sending) return;
      setSending(ask);
      setProblem('');
      const saved = await shared.answerList(ask.id, yes);
      setSending(null);
      if (saved === 'saved') return setDone({ ask, yes });
      if (saved !== 'taken') return setProblem(saved === 'phone' ? t('This number is already on the list.') : away);
      show(t('Someone else has already answered this one.'));
      router.dismissTo('/work');
    });
  const takeBack = once(async () => {
    if (sending) return;
    setSending(ask);
    setProblem('');
    if (await shared.takeBackList(ask.id)) return goBack();
    setSending(null);
    setProblem(away);
  });
  const mine = canAnswerList(setup, person, ask);
  const living = getPeople(person, setup).filter((p) => p.flat === flat || p.otherFlats?.includes(flat ?? ''));
  const facts = what === 'home' ? [...(phone ? [spaced(phone)] : []), t(homeKinds.find((k) => k.kind === kind)!.label)] : [t('New number: {0}', spaced(phone!)), t('Old number: {0}', spaced((at ?? who)?.phone ?? ''))];
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          {mine ? (
            <>
              <Button label={t(sending ? 'Please wait' : what === 'home' ? 'Yes, add them' : 'Yes, change it')} onPress={answer(true)} />
              <Button kind="other" label={t(what === 'home' ? 'No, do not add them' : 'No, keep the old number')} onPress={answer(false)} />
            </>
          ) : (
            <Button kind="other" label={t(sending ? 'Please wait' : 'Take this request back')} onPress={takeBack} />
          )}
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{what === 'home' ? t('Should {0} be added to {1}?', name, flat!) : t('Should {0} have a new number?', name)}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{facts.join('\n')}</Body>
      <Body style={{ color: colors.ink }}>{t('{0} asked for this on {1}.', asker.name, day(on.slice(0, 10)))}</Body>
      {what === 'home' && living.length > 0 && <Body>{t('Living in {0} now: {1}. If someone has left, move them out too.', flat!, living.map((p) => p.name).join(', '))}</Body>}
      {mine ? (
        <Body>{t(what === 'home' ? 'They will see who visits this home, and can let people in. Say yes only if you know that they live there.' : what === 'phone' ? 'Whoever has this number can open their home in Nestly. Speak to them before you say yes.' : 'The guards sign in with this number. Say yes only if it is really the society’s phone.')}</Body>
      ) : (
        <Body>{someoneCanAgree(setup, person, asker.id) ? t('Another committee member, from another flat, must agree first.') : t('Nobody else on the committee can agree. Call the Nestly team.')}</Body>
      )}
    </Screen>
  );
}
