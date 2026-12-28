import { router } from 'expo-router';
import { useState } from 'react';

import type { Expected } from '@/data/types';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { useOnce } from '@/use-once';

/** Saves a delivery or cab a home expects, then shows what the guard will do. */
export function useExpect() {
  const { t } = useLanguage();
  const session = useSession();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const once = useOnce();
  const expect = (wanted: Omit<Expected, 'id' | 'madeAt'>) =>
    once(async () => {
      if (busy) return;
      setBusy(true);
      setProblem('');
      const made = await session.expect(wanted);
      setBusy(false);
      if (made === 'many') return setProblem(t('That is 20 for today. You can add more tomorrow.'));
      if (made === 'away') return setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
      // Leaves only home behind this, so Back can't return here and add another.
      router.dismissTo('/home');
      router.push({ pathname: '/coming-done', params: { id: made.id } });
    });
  return { busy, problem, setProblem, expect };
}
