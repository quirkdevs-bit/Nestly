import { Redirect, router } from 'expo-router';
import { View } from 'react-native';

import { BackButton, Body, Button, Footer, Heading, ListRow, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

/** People who come to this home most days. */
export default function HelpersScreen() {
  const { t } = useLanguage();
  const { helpers } = useSession();
  if (!helpers.length) return <Redirect href="/home" />;
  return (
    <Screen
      footer={
        <Footer>
          <Button label={t('Add another person')} onPress={() => router.push('/helper-kind')} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('Daily help')}</Heading>
      <Body>{t('The guard lets them in without asking you each time.')}</Body>
      <View>
        {helpers.map(({ id, name, kind, cameToday, worksHere }) => (
          <ListRow key={id} label={name} note={worksHere === null ? t('The guard has not asked them yet') : !worksHere ? t('Said they do not work for you') : cameToday ? t('{0}, {1}', t(kind), t('Came today')) : t(kind)} onPress={() => router.push({ pathname: '/helper', params: { id } })} />
        ))}
      </View>
    </Screen>
  );
}
