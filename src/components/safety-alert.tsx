import { router } from 'expo-router';

import { placeOf, safetyAlerts, safetyState } from '@/data/safety';
import { useLanguage } from '@/i18n/language';
import { todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { NowCard } from './ui';

/** Tells the committee when a safety date is close or has passed. */
export function SafetyAlert() {
  const { t } = useLanguage();
  const { person, extras } = useSession();
  const today = todayIso();
  const first = person && safetyAlerts(extras, person, today)[0];
  if (!first) return null;
  return (
    <NowCard
      title={safetyState(first, today) === 'passed' ? t('A safety date has passed') : t('A safety date is close')}
      detail={`${t(first.kind)}, ${placeOf(t, first.place)}`}
      action={t('See safety')}
      onPress={() => router.push('/safety')}
    />
  );
}
