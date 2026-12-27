import { Pressable, StyleSheet, View } from 'react-native';

import { Body } from '@/components/ui';
import { colors, fonts } from '@/theme';
import { Text } from './text';

type Props = { title: string; detail: string; action: string; /** What the button says aloud, with the person's name. */ spoken: string; main?: boolean; onPress: () => void };

/** Someone on the guard's screen, with the one thing to record about them. */
export function PersonRow({ title, detail, action, spoken, main, onPress }: Props) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Body style={styles.name}>{title}</Body>
        <Body style={{ fontSize: 18, lineHeight: 26 }}>{detail}</Body>
      </View>
      <Pressable role="button" aria-label={spoken} onPress={onPress} style={({ pressed }) => [styles.button, main && styles.main, pressed && { opacity: 0.7 }]}>
        <Text style={[styles.text, main && { color: colors.white }]}>{action}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontFamily: fonts.strong, fontSize: 21, color: colors.ink },
  button: { minHeight: 62, minWidth: 92, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  main: { backgroundColor: colors.green, borderColor: colors.green },
  text: { fontFamily: fonts.strong, fontSize: 19, lineHeight: 27, color: colors.ink },
});
