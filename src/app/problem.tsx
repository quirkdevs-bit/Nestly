import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { useMessage } from '@/components/message';
import { KeptPhoto } from '@/components/kept-photo';
import { stepPhrases } from '@/components/problem-row';
import { Text } from '@/components/text';
import { BackButton, Body, Button, CallBar, Footer, Heading, Screen, UndoBar } from '@/components/ui';
import { findProblem, isOwnProblem, nextStates, problemTitles } from '@/data/problems';
import type { ProblemState } from '@/data/types';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import type { Phrase } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useOnce } from '@/use-once';

const said = { coming: 'You said someone is coming.', fixed: 'You said it is fixed.', again: 'You said it is still broken.' } as const satisfies Partial<Record<ProblemState, Phrase>>;

/** One report and what has happened to it. Its flat follows it, and the committee answers it. */
export default function ProblemScreen() {
  const { t, when } = useLanguage();
  const { person, extras, shared } = useSession();
  const show = useMessage();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const [answered, setAnswered] = useState<keyof typeof said | null>(null); // Undo lasts until they leave.
  const [busy, setBusy] = useState(false);
  const once = useOnce();

  const problem = person && findProblem(extras, person, id);
  const news = !!problem && isOwnProblem(person, problem) && !problem.seen;
  useEffect(() => {
    if (news) shared.seeProblem(id);
  }, [news, id, shared]);
  if (!problem) return <Redirect href="/home" />;

  const own = isOwnProblem(person, problem);
  const save = async (state: ProblemState | null) => {
    if (busy) return false;
    setBusy(true);
    const saved = await shared.answerProblem(id, state);
    setBusy(false);
    if (saved === 'taken') show(t('Someone else has already answered this one.'));
    if (saved === 'late') show(t('It is too late to undo this.'));
    if (saved === 'away') show(t('Nestly can’t be reached. Check the internet and try again.'));
    if (saved !== 'saved' && saved !== 'away') setAnswered(null); // It stands differently now.
    return saved === 'saved';
  };
  const answer = (state: ProblemState) =>
    once(async () => {
      if (state !== 'new' && (await save(state))) setAnswered(state);
    });
  const undo = once(async () => {
    if (await save(null)) setAnswered(null);
  });
  const call = once(async () => {
    const phone = await shared.reporterPhone(id);
    if (phone === 'away') show(t('Nestly can’t be reached. Check the internet and try again.'));
    else if (phone === 'none') show(t('{0} has left the society, so there is no number to call.', problem.name));
    else if (phone === 'made-up' || Platform.OS === 'web') show(t('Your phone will ring {0}.', problem.name));
    else Linking.openURL(`tel:+91${phone}`).catch(() => show(t('Please dial {0} on your phone.', phone)));
  });

  return (
    <Screen
      footer={
        <>
          <Footer>
            {answered && <UndoBar text={t(said[answered])} onUndo={undo} />}
            {nextStates(problem, person).map((state, i) => (
              <Button key={state} kind={i || !person.committee || state === 'again' ? 'other' : 'main'} label={t(stepPhrases[state])} onPress={answer(state)} />
            ))}
          </Footer>
          {!own && <CallBar calls={[{ label: t('Call the resident'), onPress: call }]} />}
        </>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t(problemTitles[problem.kind])}</Heading>
      <Body style={{ color: colors.ink }}>
        {!own && `${t('{0}, {1}', problem.flat, problem.name)}\n`}
        {problem.where === 'flat' ? t('Inside the flat') : t('A shared place')}
      </Body>
      {!!problem.words && <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{problem.words}</Body>}
      {!!problem.photo && <KeptPhoto of="problems" photo={problem.photo} alt={t('Photo of what is broken')} />}
      <View>
        {problem.steps.map(({ state, at }, i) => (
          <View key={i} style={styles.step}>
            <Text style={[styles.what, i < problem.steps.length - 1 && { fontFamily: fonts.body }]}>{t(stepPhrases[state])}</Text>
            <Text style={styles.when}>{when(at)}</Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  step: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 12, gap: 2 },
  what: { fontFamily: fonts.strong, fontSize: 21, lineHeight: 29, color: colors.ink },
  when: { fontFamily: fonts.body, fontSize: 18, lineHeight: 26, color: colors.muted },
});
