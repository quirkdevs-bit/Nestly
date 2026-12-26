import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';

/** Committee members are residents too, so they switch between two homes. Others never see this. */
export function AreaSwitch({ current }: { current: 'home' | 'committee' }) {
  const { t } = useLanguage();
  const { access } = useSession();
  if (!access.committee) return null;
  const tabs = [
    { id: 'home', label: t('My home'), open: () => router.dismissTo('/home') },
    { id: 'committee', label: t('Committee'), open: () => router.push('/committee') },
  ];
  return (
    <View role="tablist" style={styles.bar}>
      {tabs.map(({ id, label, open }) => {
        const chosen = id === current;
        return (
          <Pressable key={id} role="tab" aria-selected={chosen} onPress={chosen ? undefined : open} style={[styles.tab, chosen && { backgroundColor: colors.green }]}>
            <Text style={[styles.text, chosen && { color: colors.white }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line },
  tab: { flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center', padding: 8 },
  text: { fontFamily: fonts.strong, fontSize: 20, lineHeight: 28, color: colors.ink, textAlign: 'center' },
});
