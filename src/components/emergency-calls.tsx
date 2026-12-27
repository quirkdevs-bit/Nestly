import { View } from 'react-native';

import { ChoiceCard } from '@/components/choice-card';
import { HELPLINE } from '@/data/emergency';
import type { EmergencyContact, EmergencyNumbers } from '@/data/types';
import { useLanguage } from '@/i18n/language';
import { spaced } from '@/use-call';

type Props = { numbers: EmergencyNumbers; /** On made-up data the guard has no number, and is still shown. */ always?: boolean; onCall: (who: 'guard' | EmergencyContact) => void };

/** The people to ring, nearest first. Each number is written out too, in case this phone can't dial by itself. */
export function EmergencyCalls({ numbers: { guard, contact }, always, onCall }: Props) {
  const { t } = useLanguage();
  return (
    <View style={{ gap: 14 }}>
      {(!!guard || always) && <ChoiceCard label={t('Call the guard')} detail={guard ? t('{0}, {1}', t('At the gate'), spaced(guard)) : t('At the gate')} onPress={() => onCall('guard')} />}
      {contact && <ChoiceCard label={t('Call {0}', contact.name)} detail={spaced(contact.phone)} onPress={() => onCall(contact)} />}
      <ChoiceCard label={t('Call {0}', HELPLINE)} detail={t('Police, fire and ambulance')} onPress={() => onCall({ name: HELPLINE, phone: HELPLINE })} />
    </View>
  );
}
