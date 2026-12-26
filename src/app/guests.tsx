import { Redirect, router } from 'expo-router';
import { View } from 'react-native';

import { BackButton, Button, Footer, Heading, ListRow, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { isToday } from '@/i18n/translate';
import { useSession } from '@/session';

/** Today's codes, so one can be found or sent again. */
export default function GuestsScreen() {
  const { t } = useLanguage();
  const { guests } = useSession();
  const expected = guests.filter((g) => isToday(g.madeAt));
  if (!expected.length) return <Redirect href="/guest-name" />;
  return (
    <Screen
      footer={
        <Footer>
          <Button label={t('Someone else is coming')} onPress={() => router.push('/guest-name')} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('Your guests today')}</Heading>
      <View>
        {expected.map(({ name, code }) => (
          <ListRow key={code} label={name} note={`${code.slice(0, 3)} ${code.slice(3)}`} onPress={() => router.push({ pathname: '/guest-pass', params: { code } })} />
        ))}
      </View>
    </Screen>
  );
}
