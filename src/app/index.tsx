import { router } from 'expo-router';

import { LanguageChoice } from '@/components/language-choice';
import { HomeScene } from '@/components/scenes';
import { Screen } from '@/components/ui';
import { useLanguage } from '@/i18n/language';

export default function LanguageScreen() {
  const { t } = useLanguage();
  return (
    <Screen scene={<HomeScene label={t('Your building, with your window lit')} />}>
      <LanguageChoice onChosen={() => router.push('/phone')} />
    </Screen>
  );
}
