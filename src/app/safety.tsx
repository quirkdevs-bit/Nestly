import { router } from 'expo-router';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { useMessage } from '@/components/message';
import { Text } from '@/components/text';
import { BackButton, Body, Button, Heading, Icon, ListRow, Screen } from '@/components/ui';
import { safetyList, safetyState } from '@/data/safety';
import type { SafetyItem } from '@/data/types';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';

/** Emergency numbers and fire steps for everyone, and the dates that keep the society safe. Only the committee can change them. */
export default function SafetyScreen() {
  const { t, day } = useLanguage();
  const { access, extras } = useSession();
  const show = useMessage();
  const today = todayIso();
  const items = safetyList(extras);
  // Opens the phone's own dialler with the number filled in. The person still presses call.
  const call = (number: string) => () => void Linking.openURL(`tel:${number}`).catch(() => show(t('Please dial {0} on your phone.', number)));

  const date = (iso: string) => `${day(iso)} ${iso.slice(0, 4)}`;
  const row = (item: SafetyItem) => {
    const state = safetyState(item, today);
    const due = state === 'passed' ? t('The date passed on {0}', date(item.dueOn)) : t('Due by {0}', date(item.dueOn));
    const lines = (
      <>
        <Text style={styles.kind}>{t(item.kind)}</Text>
        <Text style={styles.small}>{item.place}</Text>
        <Text style={[styles.small, state !== 'fine' && styles.urgent]}>{due}</Text>
      </>
    );
    if (!access.sharedWork) return <View key={item.id} style={styles.item}>{lines}</View>;
    return (
      <Pressable
        key={item.id}
        role="button"
        aria-label={`${t(item.kind)}, ${item.place}. ${due}`}
        onPress={() => router.push({ pathname: '/safety-item', params: { id: item.id } })}
        style={({ pressed }) => [styles.item, styles.openable, pressed && { opacity: 0.7 }]}>
        <View style={{ flex: 1, gap: 4 }}>{lines}</View>
        <Icon name="next" />
      </Pressable>
    );
  };

  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Safety')}</Heading>
      <Button big label={t('Any emergency: call {0}', '112')} onPress={call('112')} />
      <Button kind="other" label={t('Fire: call {0}', '101')} onPress={call('101')} />
      <Button kind="other" label={t('Ambulance: call {0}', '108')} onPress={call('108')} />
      <View>
        <ListRow label={t('What to do in a fire')} onPress={() => router.push('/safety-fire')} />
      </View>
      <Text role="heading" style={styles.title}>{t('Safety checks in this society')}</Text>
      {access.sharedWork && <Button label={t('Add a safety check')} onPress={() => router.push('/safety-kind')} />}
      <View>{items.map(row)}</View>
      {!items.length && <Body>{t('None have been added yet.')}</Body>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.strong, fontSize: 24, lineHeight: 33, color: colors.ink },
  item: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 14, gap: 4 },
  openable: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  kind: { fontFamily: fonts.strong, fontSize: 21, lineHeight: 29, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 19, lineHeight: 27, color: colors.muted },
  urgent: { fontFamily: fonts.strong, color: colors.clay },
});
