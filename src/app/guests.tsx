import { Redirect, router } from 'expo-router';
import { View } from 'react-native';

import { BackButton, Button, Footer, Heading, ListRow, Screen } from '@/components/ui';
import { expectedName, expectedToday } from '@/data/visits';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { isToday } from '@/i18n/translate';
import { useSession } from '@/session';

/** Guests with a code, deliveries and cabs of today, so that one can be found, sent again or taken off. */
export default function GuestsScreen() {
  const { t } = useLanguage();
  const { guests, expected } = useSession();
  const coming = guests.filter((g) => isToday(g.madeAt));
  const others = expectedToday(expected);
  if (!coming.length && !others.length) return <Redirect href="/coming" />;
  return (
    <Screen
      footer={
        <Footer>
          <Button label={t('Someone else is coming')} onPress={() => router.push('/coming')} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('Coming today')}</Heading>
      <View>
        {others.map((e) => (
          <ListRow key={e.id} label={expectedName(t, e)} note={t(e.answer === 'in' ? 'Let them in' : 'Keep it at the gate')} onPress={() => router.push({ pathname: '/coming-done', params: { id: e.id } })} />
        ))}
        {coming.map(({ name, code }) => (
          <ListRow key={code} label={name} note={`${code.slice(0, 3)} ${code.slice(3)}`} onPress={() => router.push({ pathname: '/guest-pass', params: { code } })} />
        ))}
      </View>
    </Screen>
  );
}
