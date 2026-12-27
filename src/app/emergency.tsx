import { router } from 'expo-router';

import { EmergencyCalls } from '@/components/emergency-calls';
import { BackButton, Heading, ListRow, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { useCall } from '@/use-call';

/** Opening this calls nobody, so a stray tap on home does no harm. */
export default function EmergencyScreen() {
  const { t } = useLanguage();
  const { emergency, home } = useSession();
  const call = useCall();
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Who do you want to call?')}</Heading>
      <EmergencyCalls numbers={emergency} always={!home?.phones} onCall={call} />
      <ListRow label={t(emergency.contact ? 'Change the family member' : 'Add a family member to call')} onPress={() => router.push(emergency.contact ? '/emergency-contact' : '/emergency-name')} />
    </Screen>
  );
}
