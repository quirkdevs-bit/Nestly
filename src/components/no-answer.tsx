import { useState } from 'react';
import { View } from 'react-native';

import { Button, Footer, Heading, Screen } from '@/components/ui';
import { useLanguage } from '@/i18n/language';

/** The whole screen when the server can't be reached and there is nothing to show yet. */
export function NoAnswer({ onTryAgain }: { onTryAgain: () => void | Promise<unknown> }) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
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
    </Screen>
  );
}
