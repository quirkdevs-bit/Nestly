import { router } from 'expo-router';

import { GateScene } from '@/components/scenes';
import { Button, Choice, Footer, Heading, LanguageButton, Screen } from '@/components/ui';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';

export default function DutyScreen() {
  const { t } = useLanguage();
  const { gate, signOut } = useSession();
  return (
    <Screen
      scene={
        <>
          <GateScene label={t('The gate')} />
          <LanguageButton onPress={() => router.push('/language')} />
        </>
      }
      footer={
        <Footer>
          <Button kind="other" label={t('Sign out')} onPress={signOut} />
        </Footer>
      }>
      <Heading>{t('Who is on duty?')}</Heading>
      {gate?.guards.map((guard) => (
        <Choice key={guard.id} label={guard.name} onPress={() => router.push({ pathname: '/pin', params: { guardId: guard.id } })} />
      ))}
    </Screen>
  );
}
