import { Linking, Platform } from 'react-native';

import { useMessage } from '@/components/message';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

/** Ten digits in two groups. A short number such as 112 stays as it is. */
export const spaced = (phone: string) => (phone.length === 10 ? `${phone.slice(0, 5)}\u00a0${phone.slice(5)}` : phone);

/** Opens the phone's own dialler with the number filled in: the person still presses call. A browser shows the number instead. */
export function useDial() {
  const { t } = useLanguage();
  const show = useMessage();
  return (phone: string) => {
    const dial = () => show(t('Please dial {0} on your phone.', spaced(phone)));
    if (Platform.OS === 'web') dial();
    else Linking.openURL(`tel:${phone.length === 10 ? '+91' : ''}${phone}`).catch(dial);
  };
}

/** Rings the gate phone, the society's secretary, or someone whose number is on the screen. On made-up data it only says so. */
export function useCall() {
  const { t } = useLanguage();
  const { home } = useSession();
  const show = useMessage();
  const dial = useDial();
  return (who: 'guard' | 'secretary' | { name: string; phone: string }) => {
    if (!home) return;
    if (!home.phones) return show(typeof who === 'object' ? t('Your phone will ring {0} now.', who.name) : who === 'guard' ? t('Your phone will ring the guard now.') : t('Your phone will ring {0}, the secretary.', home.secretaryName));
    const phone = typeof who === 'object' ? who.phone : home.phones[who];
    if (phone) dial(phone);
    else show(t('There is no number to call.'));
  };
}
