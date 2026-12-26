import { router } from 'expo-router';
import { View } from 'react-native';

import { ProblemRow } from '@/components/problem-row';
import { BackButton, Body, Button, Heading, Screen } from '@/components/ui';
import { ownProblems } from '@/data/problems';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

/** This flat's own reports. */
export default function ProblemsScreen() {
  const { t } = useLanguage();
  const { person, extras } = useSession();
  if (!person) return null;
  const problems = ownProblems(extras, person);
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Something is broken')}</Heading>
      <Button label={t('Report something new')} onPress={() => router.push('/problem-kind')} />
      {problems.length ? <View>{problems.map((p) => <ProblemRow key={p.id} problem={p} />)}</View> : <Body>{t('Your flat has not reported anything.')}</Body>}
    </Screen>
  );
}
