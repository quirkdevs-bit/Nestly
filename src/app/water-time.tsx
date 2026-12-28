import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { BackButton, Body, Choice, Heading, Problem, Screen } from '@/components/ui';
import { dayParts, endsAfter, isStart, startsIn } from '@/data/water';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { useOnce } from '@/use-once';

const short = (time: string) => `${Number(time.slice(0, 2)) % 12 || 12}${time.slice(2)}`;

/** Three questions, each on its own page: which part of the day, from when, and until when. */
export default function WaterTimeScreen() {
  const { t, clock } = useLanguage();
  const { shared } = useSession();
  const asked = useLocalSearchParams<{ part?: string; from?: string }>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const once = useOnce();
  const part = dayParts.find((p) => p === asked.part);
  const from = isStart(asked.from) ? asked.from : null;

  if (from) {
    const save = (to: string) =>
      once(async () => {
        if (busy) return;
        setBusy(true);
        setProblem('');
        const saved = await shared.addWaterTime({ from, to });
        setBusy(false);
        if (saved === 'saved') return router.dismissTo('/water-times');
        setProblem(t(saved === 'taken' ? 'This runs into a time that is already on the list.' : 'Nestly can’t be reached. Check the internet and try again.'));
      });
    return (
      <Screen footer={problem ? <Problem>{problem}</Problem> : undefined}>
        <BackButton onPress={goBack} />
        <Body>{t('From {0}', clock(`T${from}`))}</Body>
        <Heading>{t('Until when?')}</Heading>
        {endsAfter(from).map((to) => (
          <Choice key={to} label={clock(`T${to}`)} onPress={save(to)} />
        ))}
      </Screen>
    );
  }
  if (part)
    return (
      <Screen>
        <BackButton onPress={goBack} />
        <Body>{t(part)}</Body>
        <Heading>{t('From what time?')}</Heading>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {startsIn(part).map((time) => (
            <Choice key={time} label={short(time)} spoken={clock(`T${time}`)} style={{ flexGrow: 1, flexBasis: '40%' }} onPress={() => router.push({ pathname: '/water-time', params: { from: time } })} />
          ))}
        </View>
      </Screen>
    );
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('In which part of the day?')}</Heading>
      {dayParts.map((p) => (
        <Choice key={p} label={t(p)} onPress={() => router.push({ pathname: '/water-time', params: { part: p } })} />
      ))}
    </Screen>
  );
}
