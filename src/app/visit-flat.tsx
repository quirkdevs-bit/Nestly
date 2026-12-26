import { router } from 'expo-router';

import { FlatEntry } from '@/components/flat-entry';
import { BackButton } from '@/components/ui';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

export default function VisitFlatScreen() {
  const { t } = useLanguage();
  const { setDraft, gate, online } = useSession();
  return (
    <FlatEntry
      title={t('Which flat?')}
      flats={gate?.flats}
      hint={online ? undefined : t('To try it here: block A says yes, block B says no, block C does not answer.')}
      back={<BackButton onPress={() => router.dismissTo('/gate')} />}
      onFlat={(flat) => {
        setDraft((draft) => ({ ...draft, flat }));
        router.push('/visit-why');
      }}
    />
  );
}
