import { View } from 'react-native';

import { ProblemRow } from '@/components/problem-row';
import { BackButton, Body, Heading, Screen } from '@/components/ui';
import { allProblems } from '@/data/problems';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

/** Every report in the society, for the committee. */
export default function ProblemsAllScreen() {
  const { t } = useLanguage();
  const { person, extras } = useSession();
  if (!person) return null;
  const problems = allProblems(extras, person);
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Broken things')}</Heading>
      {problems.length ? <View>{problems.map((p) => <ProblemRow key={p.id} problem={p} all />)}</View> : <Body>{t('Nobody has reported anything.')}</Body>}
    </Screen>
  );
}
