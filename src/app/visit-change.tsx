import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { BackButton, Body, Button, Footer, Heading, ListRow, Problem, Screen } from '@/components/ui';
import type { Visit } from '@/data/types';
import { canChange } from '@/data/visits';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useNow } from '@/use-now';
import { useOnce } from '@/use-once';

const said = { in: 'Was let in', out: 'Was not let in', none: 'No one answered' } as const;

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
    const change = once(async () => {
      if (busy) return;
      setBusy(true);
      setProblem('');
      const saved = await gateWork.changeAnswer(chosen.id, wasIn ? 'out' : 'in');
      setBusy(false);
      if (!saved) return setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
      goGate();
      router.push({ pathname: '/visit-answer', params: { id: chosen.id } });
    });
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{problem}</Problem>
            <Button big label={t(busy ? 'Please wait' : wasIn ? 'Yes, do not let them in' : 'Yes, let them in')} onPress={change} />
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
