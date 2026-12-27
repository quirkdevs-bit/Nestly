import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { BackButton, Body, Button, Footer, Heading, ListRow, Problem, Screen } from '@/components/ui';
import type { Visit, VisitorAnswer } from '@/data/types';
import { canChange, orders } from '@/data/visits';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useNow } from '@/use-now';
import { useOnce } from '@/use-once';

const said = { in: 'Was let in', out: 'Was not let in', gate: 'Parcel kept at the gate', none: 'No one answered' } as const;

/** The flat has phoned the gate to put a wrong answer right. */
export default function VisitChangeScreen() {
  const { t } = useLanguage();
  const { gateWork } = useSession();
  const [chosen, setChosen] = useState<Visit | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const now = useNow(true);
  const once = useOnce();
  const goGate = () => router.dismissTo('/gate');

  if (chosen) {
    const wasIn = chosen.answer?.result === 'in';
    const back = () => {
      if (busy) return;
      setProblem('');
      setChosen(null);
    };
    const to = (result: VisitorAnswer) => once(async () => {
      if (busy) return;
      setBusy(true);
      setProblem('');
      const saved = await gateWork.changeAnswer(chosen.id, result);
      setBusy(false);
      if (!saved) return setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
      goGate();
      router.push({ pathname: '/visit-answer', params: { id: chosen.id } });
    });
    if (chosen.reason === 'Delivery') {
      // Three answers are possible, so the guard chooses what the flat says now.
      const others = (['in', 'gate', 'out'] as const).filter((result) => result !== chosen.answer?.result);
      return (
        <Screen
          footer={
            <Footer>
              <Problem>{problem}</Problem>
              {others.map((result) => (
                <Button key={result} big kind="other" label={t(orders[result])} onPress={to(result)} />
              ))}
            </Footer>
          }>
          <BackButton onPress={back} />
          <Body>{t('{0}, {1}', chosen.name, chosen.flat)}</Body>
          <Heading>{t('What does {0} say now?', chosen.flat)}</Heading>
          <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{busy ? t('Please wait') : t('Only if {0} has called you.', chosen.flat)}</Body>
        </Screen>
      );
    }
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{problem}</Problem>
            <Button big label={t(busy ? 'Please wait' : wasIn ? 'Yes, do not let them in' : 'Yes, let them in')} onPress={to(wasIn ? 'out' : 'in')} />
            <Button big kind="other" label={t('No, nothing changed')} onPress={back} />
          </Footer>
        }>
        <BackButton onPress={back} />
        <Heading>{t(wasIn ? 'Do not let {0} in?' : 'Let {0} in after all?', chosen.name)}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{t('Only if {0} has called you.', chosen.flat)}</Body>
        {wasIn && <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{t('If they have already gone in, tell {0}.', chosen.flat)}</Body>}
      </Screen>
    );
  }

  const visits = canChange(gateWork.visits, now);
  return (
    <Screen>
      <BackButton onPress={goGate} />
      <Heading>{t('Who did the flat call about?')}</Heading>
      <View>
        {visits.map((visit) => (
          <ListRow key={visit.id} label={t('{0}, {1}', visit.name, visit.flat)} note={t(said[visit.answer!.result])} onPress={once(() => setChosen(visit))} />
        ))}
      </View>
      {!visits.length && <Body>{t('Only answers from the last 30 minutes can be changed.')}</Body>}
    </Screen>
  );
}
