import { router } from 'expo-router';

import { BackButton, Body, Choice, Heading, Screen } from '@/components/ui';
import { companies } from '@/data/visits';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';

export default function ComingCompanyScreen() {
  const { t } = useLanguage();
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Which company is bringing it?')}</Heading>
      {companies.map((company) => (
        <Choice key={company} label={t(company)} onPress={() => router.push({ pathname: '/coming-what', params: { company } })} />
      ))}
      <Body>{t('Is it another company? Then the guard asks you when it comes.')}</Body>
    </Screen>
  );
}
