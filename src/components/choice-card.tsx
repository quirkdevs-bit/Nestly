import { Pressable, StyleSheet } from 'react-native';

import { colors, fonts } from '@/theme';
import { Text } from './text';

type Props = { label: string; detail: string; chosen?: boolean; disabled?: boolean; onPress: () => void };

/** A large choice with a line that explains it. */
export function ChoiceCard({ label, detail, chosen, disabled, onPress }: Props) {
  return (
    <Pressable
      role="button"
      aria-label={label}
      aria-selected={chosen}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.card, chosen && { backgroundColor: colors.green }, disabled && styles.disabled, pressed && { opacity: 0.7 }]}>
      <Text style={[styles.label, chosen && { color: colors.white }]}>{label}</Text>
      <Text style={[styles.detail, chosen && { color: colors.white }]}>{detail}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: 84, borderRadius: 18, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 20, paddingVertical: 12, justifyContent: 'center' },
  disabled: { backgroundColor: 'transparent', borderColor: colors.line },
  label: { fontFamily: fonts.strong, fontSize: 24, lineHeight: 33, color: colors.ink },
  detail: { fontFamily: fonts.body, fontSize: 19, lineHeight: 27, color: colors.muted },
});
