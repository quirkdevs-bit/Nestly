import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { EmergencyCalls } from '@/components/emergency-calls';
import { Button, Footer, Heading, Screen } from '@/components/ui';
import { keptEmergency } from '@/data/emergency';
import type { EmergencyNumbers } from '@/data/types';
import { useLanguage } from '@/i18n/language';
import { useDial } from '@/use-call';

/** The whole screen when the server can't be reached and there is nothing to show yet. `emergency`: calling still works, from the numbers kept on this phone. */
export function NoAnswer({ onTryAgain, emergency }: { onTryAgain: () => void | Promise<unknown>; emergency?: boolean }) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [numbers, setNumbers] = useState<EmergencyNumbers | null>(null);
  const dial = useDial();
  useEffect(() => {
    if (emergency) keptEmergency().then(setNumbers);
  }, [emergency]);
  const tryAgain = async () => {
    if (busy) return;
    setBusy(true);
    await onTryAgain();
    setBusy(false);
  };
  return (
    <Screen
      footer={
        <Footer>
          <Button label={t(busy ? 'Please wait' : 'Try again')} onPress={tryAgain} />
        </Footer>
      }>
      <View style={{ height: 60 }} />
      <Heading>{t('Nestly can’t be reached. Check the internet and try again.')}</Heading>
      {numbers && (
        <>
          <Heading style={{ marginTop: 20 }}>{t('Emergency')}</Heading>
          <EmergencyCalls numbers={numbers} onCall={(who) => dial(who === 'guard' ? numbers.guard! : who.phone)} />
        </>
      )}
    </Screen>
  );
}
