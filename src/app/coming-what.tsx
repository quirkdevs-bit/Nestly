import { Redirect, useLocalSearchParams } from 'expo-router';

import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { companies } from '@/data/visits';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useExpect } from '@/use-expect';

/** Whether a delivery comes to the door or stays at the gate. */
export default function ComingWhatScreen() {
  const { t } = useLanguage();
  const { company: wanted } = useLocalSearchParams<{ company?: string }>();
  const { busy, problem, expect } = useExpect();
  const company = companies.find((c) => c === wanted);
  if (!company) return <Redirect href="/home" />;
  const to = (answer: 'in' | 'gate') => expect({ reason: 'Delivery', company, plate: null, answer });
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button big icon="tick" label={t('Let them come to my door')} onPress={to('in')} />
          <Button big kind="other" icon="parcel" label={t('Keep it at the gate')} onPress={to('gate')} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Body>{t('Delivery: {0}', t(company))}</Body>
      <Heading>{t('What should the guard do when it comes?')}</Heading>
      {busy && <Body>{t('Please wait')}</Body>}
    </Screen>
  );
}
