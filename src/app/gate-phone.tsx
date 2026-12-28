import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { BackButton, Body, Button, Footer, Heading, ListRow, Screen } from '@/components/ui';
import { listAsks } from '@/data/list-asks';
import { getGatePhones } from '@/data/sample';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

/** The phone at one gate: another number, or signed out because it is lost. */
export default function GatePhoneScreen() {
  const { t } = useLanguage();
  const { person, setup } = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const once = useOnce();
  const gate = person && getGatePhones(person, setup).find((g) => g.id === id);
  if (!person || !gate) return <Redirect href="/guards" />;
  const asked = listAsks(setup, person).find((a) => a.gate === gate.id);
  return (
    <Screen
      footer={
        <Footer>
          <Button kind="other" label={t('Change phone number')} onPress={once(() => router.push({ pathname: '/resident-phone', params: { id: gate.id } }))} />
          <Button kind="other" label={t('This phone is lost')} onPress={once(() => router.push({ pathname: '/lost-phone', params: { gate: gate.id } }))} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('Phone at Gate {0}', gate.number)}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{`${gate.phone.slice(0, 5)} ${gate.phone.slice(5)}`}</Body>
      <Body>{t('Guards start their shift on this phone.')}</Body>
      {asked && (
        <View>
          <ListRow label={t('New number: {0}', `${asked.phone!.slice(0, 5)}\u00a0${asked.phone!.slice(5)}`)} note={t('Waiting for another member’s yes')} onPress={() => router.push({ pathname: '/second-yes', params: { id: asked.id } })} />
        </View>
      )}
    </Screen>
  );
}
