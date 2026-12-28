import { Redirect, router } from 'expo-router';

import { BackButton, Body, Choice, Heading, Screen } from '@/components/ui';
import type { Company } from '@/data/types';
import { companies } from '@/data/visits';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

/** The flat sees the company, and may have said beforehand what to do with its delivery. */
export default function VisitCompanyScreen() {
  const { t } = useLanguage();
  const { draft, setDraft } = useSession();
  if (!draft.flat || draft.reason !== 'Delivery') return <Redirect href="/gate" />;
  const choose = (company: Company | null) => () => {
    setDraft((d) => ({ ...d, company }));
    router.push('/visit-name');
  };
  return (
    <Screen>
      <BackButton onPress={() => router.dismissTo('/visit-why')} />
      <Body>{t('{0}, {1}', draft.flat, t(draft.reason))}</Body>
      <Heading>{t('Which company are they from?')}</Heading>
      {companies.map((company) => (
        <Choice key={company} label={t(company)} onPress={choose(company)} />
      ))}
      <Choice label={t('Another company')} onPress={choose(null)} />
    </Screen>
  );
}
