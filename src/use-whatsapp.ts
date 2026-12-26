import { useMessage } from '@/components/message';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { openWhatsApp } from '@/whatsapp';

/** Opens WhatsApp with these lines. On made-up data it only says so, with `said`: made-up phone numbers may be somebody's. */
export function useWhatsApp() {
  const { t } = useLanguage();
  const { online } = useSession();
  const show = useMessage();
  return async (said: string, lines: string[], phone?: string | null) => {
    if (!online) return show(said);
    if (!(await openWhatsApp(lines.join('\n'), phone))) show(t('WhatsApp could not be opened.'));
  };
}
