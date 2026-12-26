import { Linking, Platform, Share } from 'react-native';

/** Opens WhatsApp with the words written; nothing is sent until the person taps Send there. Without `phone` they choose who gets it. Without WhatsApp, the phone's own list of ways to send opens. */
export async function openWhatsApp(text: string, phone?: string | null): Promise<boolean> {
  const words = encodeURIComponent(text);
  if (Platform.OS === 'web') {
    const page = `https://wa.me/${phone ? `91${phone}` : ''}?text=${words}`;
    // A browser may refuse a new tab that opens after a wait.
    if (!window.open(page, '_blank')) window.location.assign(page);
    return true;
  }
  try {
    await Linking.openURL(`whatsapp://send?text=${words}${phone ? `&phone=91${phone}` : ''}`);
    return true;
  } catch {
    return Share.share({ message: text }).then(() => true, () => false);
  }
}
