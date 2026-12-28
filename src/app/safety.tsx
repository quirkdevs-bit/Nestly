import { router } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';

import { useMessage } from '@/components/message';
import { SafetyRow } from '@/components/safety-row';
import { Text } from '@/components/text';
import { BackButton, Body, Button, Heading, ListRow, Screen } from '@/components/ui';
import { fireStanding, safetyList } from '@/data/safety';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';

/** Emergency numbers and fire steps for everyone, and the dates that keep the society safe. Only the committee can change them. */
export default function SafetyScreen() {
  const { t } = useLanguage();
  const { access, extras } = useSession();
  const show = useMessage();
  const today = todayIso();
  const items = safetyList(extras);
  // Opens the phone's own dialler with the number filled in. The person still presses call.
  const call = (number: string) => () => void Linking.openURL(`tel:${number}`).catch(() => show(t('Please dial {0} on your phone.', number)));

  const standing = fireStanding(extras, today).state;

  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Safety')}</Heading>
      <Button big label={t('Any emergency: call {0}', '112')} onPress={call('112')} />
      <Button kind="other" label={t('Fire: call {0}', '101')} onPress={call('101')} />
      <Button kind="other" label={t('Ambulance: call {0}', '108')} onPress={call('108')} />
      <View>
        <ListRow label={t('Fire safety')} note={standing === 'care' ? t('Needs attention') : standing === 'fine' ? t('In date') : undefined} onPress={() => router.push('/fire')} />
        <ListRow label={t('What to do in a fire')} onPress={() => router.push('/safety-fire')} />
      </View>
      <Text role="heading" style={styles.title}>{t('Safety checks in this society')}</Text>
      {access.sharedWork && <Button label={t('Add a safety check')} onPress={() => router.push('/safety-kind')} />}
      <View>{items.map((item) => <SafetyRow key={item.id} item={item} opens={access.sharedWork} />)}</View>
      {!items.length && <Body>{t('None have been added yet.')}</Body>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.strong, fontSize: 24, lineHeight: 33, color: colors.ink },
});
