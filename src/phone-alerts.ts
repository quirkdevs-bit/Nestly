import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';

import type { AlertKind } from '@/data/types';
import { online } from '@/server';

// What the phone itself does about alerts: permission, its address at Google, and what is in its tray.
// Android only for now: an iPhone needs a paid Apple account. Expo Go can't get alerts and fails if this is loaded there.
const phone: typeof import('expo-notifications') | null =
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  online && Platform.OS === 'android' && !isRunningInExpoGo() ? require('expo-notifications') : null;

export const canAlert = !!phone;

// While Nestly is open the alert still shows and sounds: they may be on another screen.
phone?.setNotificationHandler({ handleNotification: async () => ({ shouldPlaySound: true, shouldShowBanner: true, shouldShowList: true, shouldSetBadge: false }) });

/** `off`: the phone can still be asked. `blocked`: only the phone's own settings can change it. */
export async function permission(ask: boolean): Promise<'on' | 'off' | 'blocked'> {
  let now = await phone!.getPermissionsAsync();
  if (!now.granted && ask) now = await phone!.requestPermissionsAsync();
  return now.granted ? 'on' : now.canAskAgain ? 'off' : 'blocked';
}

/** Names the kinds of alert, as the phone's settings show them; each can be turned off there. Android asks for permission only once there is one. */
export async function nameAlerts(visitors: string, news: string, help: string) {
  await phone!.setNotificationChannelAsync('help', { name: help, importance: phone!.AndroidImportance.HIGH, sound: 'default' });
  await phone!.setNotificationChannelAsync('news', { name: news, importance: phone!.AndroidImportance.HIGH, sound: 'default' });
  await phone!.setNotificationChannelAsync('visitors', { name: visitors, importance: phone!.AndroidImportance.MAX, vibrationPattern: [0, 400, 200, 400], enableVibrate: true, sound: 'default' });
}

/** Where Google finds this phone. */
export const phoneAddress = async () => String((await phone!.getDevicePushTokenAsync()).data);

export const giveUpAddress = () => phone?.unregisterForNotificationsAsync().catch(() => {});

export const clearAlerts = () => phone?.dismissAllNotificationsAsync().catch(() => {});

/** Takes only the visitors, or only the rest, out of the phone's tray. */
export async function clearKind(kind: 'visitors' | 'news') {
  const shown = (await phone?.getPresentedNotificationsAsync().catch(() => null)) ?? [];
  for (const { request } of shown) {
    // One that came while Nestly was closed was shown by Android itself, and only its tag is known.
    const { data } = request.content;
    const news = !!data?.news || !!data?.help || /[?&]tag=(news|help)-/.test(request.identifier);
    if (news === (kind === 'news')) phone!.dismissNotificationAsync(request.identifier).catch(() => {});
  }
}

/** `onTap` also runs for the alert that started the app. */
export function watchAlerts(onArrive: () => void, onTap: (kind: AlertKind) => void) {
  const tapped = ({ notification }: import('expo-notifications').NotificationResponse) => {
    const { news, help } = notification.request.content.data ?? {};
    phone!.clearLastNotificationResponseAsync().catch(() => {});
    onTap(help ? 'help' : news === 'bill' || news === 'notice' ? news : 'visitor');
  };
  phone!.getLastNotificationResponseAsync().then((response) => response && tapped(response), () => {});
  const watching = [phone!.addNotificationReceivedListener(onArrive), phone!.addNotificationResponseReceivedListener(tapped)];
  return () => watching.forEach((w) => w.remove());
}
