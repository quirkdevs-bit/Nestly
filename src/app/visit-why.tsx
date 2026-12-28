import { Redirect, router } from 'expo-router';

import { BackButton, Body, Choice, Heading, Screen } from '@/components/ui';
import type { Reason } from '@/data/types';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

const reasons: Reason[] = ['Guest', 'Delivery', 'Repair', 'Cab'];

export default function VisitWhyScreen() {
  const { t } = useLanguage();
  const { draft, setDraft } = useSession();
  if (!draft.flat) return <Redirect href="/gate" />;
  return (
    <Screen>
      <BackButton onPress={() => router.dismissTo('/visit-flat')} />
      <Body>{draft.flat}</Body>
      <Heading>{t('Why are they here?')}</Heading>
      {reasons.map((reason) => (
        <Choice
          key={reason}
          label={t(reason)}
          onPress={() => {
            setDraft((d) => ({ ...d, reason, company: null, plate: null }));
            router.push(reason === 'Delivery' ? '/visit-company' : reason === 'Cab' ? '/visit-cab' : '/visit-name');
          }}
        />
      ))}
    </Screen>
  );
}
