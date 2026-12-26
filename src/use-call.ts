import { Linking, Platform } from 'react-native';

import { useMessage } from '@/components/message';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

/** Rings the gate phone, or the society's secretary. On made-up data it only says so. */
export function useCall() {
  const { t } = useLanguage();
  const { home } = useSession();
  const show = useMessage();
  return (who: 'guard' | 'secretary') => {
    if (!home) return;
    if (!home.phones) return show(who === 'guard' ? t('Your phone will ring the guard now.') : t('Your phone will ring {0}, the secretary.', home.secretaryName));
    const phone = home.phones[who];
    if (!phone) return show(t('There is no number to call.'));
    const dial = () => show(t('Please dial {0} on your phone.', `${phone.slice(0, 5)}\u00a0${phone.slice(5)}`));
    if (Platform.OS === 'web') dial();
    else Linking.openURL(`tel:+91${phone}`).catch(dial);
  };
}
