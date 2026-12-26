import { router } from 'expo-router';
import { View } from 'react-native';

import { BackButton, Body, Heading, ListRow, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

/** What each society chooses. Everything is off until the committee turns it on. */
export default function SettingsScreen() {
  const { t } = useLanguage();
  const { extras } = useSession();
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('App settings')}</Heading>
      <Body>{t('Turn on only what your society has. Everyone sees the change at once.')}</Body>
      <View>
        <ListRow label={t('Accounts for tenants')} note={extras.tenantsSeeAccounts ? t('On') : t('Off')} onPress={() => router.push('/settings-tenants')} />
        <ListRow label={t('Community hall')} note={extras.hall.on ? t('On') : t('Off')} onPress={() => router.push('/settings-hall')} />
      </View>
    </Screen>
  );
}
