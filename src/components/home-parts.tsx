import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useLanguage } from '@/i18n/language';
import { colors, fonts, MAX_WIDTH } from '@/theme';
import { Text } from './text';
import { Icon, type IconName } from './ui';

// The parts only a resident's home has.

/** Two beside each other would break words apart on a narrow phone, or with large letters. */
function useOneColumn() {
  const { width, fontScale } = useWindowDimensions();
  return Math.min(width, MAX_WIDTH) / fontScale < 345;
}

export function Tiles({ children }: { children: ReactNode }) {
  const one = useOneColumn();
  return (
    <View style={styles.tiles}>
      {Children.toArray(children).map((tile, i) => (
        <View key={i} style={[styles.cell, { flexBasis: one ? '100%' : '40%' }]}>
          {tile}
        </View>
      ))}
    </View>
  );
}

/** A main job, with how it stands now. */
export function Tile({ icon, label, note, onPress }: { icon: IconName; label: string; note?: string; onPress: () => void }) {
  const one = useOneColumn();
  return (
    <Pressable role="button" onPress={onPress} style={({ pressed }) => [styles.tile, one ? styles.wide : styles.tall, pressed && styles.pressed]}>
      <Icon name={icon} color={colors.green} size={32} />
      <View style={{ flexShrink: 1 }}>
        <Text style={styles.label}>{label}</Text>
        {!!note && <Text style={styles.note}>{note}</Text>}
      </View>
    </Pressable>
  );
}

/** Help is one tap away, however far the page is scrolled. */
export function HelpBar({ onEmergency, onGuard }: { onEmergency: () => void; onGuard: () => void }) {
  const { t } = useLanguage();
  return (
    <View style={styles.bar}>
      <Pressable role="button" onPress={onEmergency} style={({ pressed }) => [styles.help, { backgroundColor: colors.clay }, pressed && styles.pressed]}>
        <Icon name="alarm" color={colors.white} size={26} />
        <Text style={[styles.helpText, { color: colors.white }]}>{t('Emergency')}</Text>
      </Pressable>
      <Pressable role="button" onPress={onGuard} style={({ pressed }) => [styles.help, { backgroundColor: colors.surface }, pressed && styles.pressed]}>
        <Icon name="phone" size={24} />
        <Text style={styles.helpText}>{t('Call the guard')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cell: { flexGrow: 1, flexShrink: 1 },
  tile: { flexGrow: 1, borderRadius: 18, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 12 },
  tall: { minHeight: 112, gap: 6 },
  wide: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 14 },
  label: { fontFamily: fonts.strong, fontSize: 20, lineHeight: 26, color: colors.ink },
  note: { fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.muted },
  bar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.line },
  help: { flex: 1, minHeight: 76, padding: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  helpText: { flexShrink: 1, fontFamily: fonts.strong, fontSize: 20, lineHeight: 27, color: colors.ink },
  pressed: { opacity: 0.7 },
});
