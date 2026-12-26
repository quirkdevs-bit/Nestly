import { someoneCanAgree } from '@/data/sample';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Body } from './ui';

/** Says that someone is not on the committee yet, and what it waits for. `by` is the member who asked. */
export function JoinWaiting({ name, by }: { name: string; by: string }) {
  const { t } = useLanguage();
  const { person, setup } = useSession();
  if (!person) return null;
  return (
    <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>
      {someoneCanAgree(setup, person, by)
        ? t('{0} joins the committee when another member, from another flat, agrees.', name)
        : t('Nobody else on the committee can agree that {0} joins. Call the Nestly team.', name)}
    </Body>
  );
}
