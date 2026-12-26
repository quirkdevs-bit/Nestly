import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { useLanguage } from '@/i18n/language';
import { colors, fonts } from '@/theme';

type Key = { id: string; digit?: string; phrase?: 'Clear' | 'Erase' };

const keys: Key[] = [
  ...'123456789'.split('').map((digit) => ({ id: digit, digit })),
  { id: 'clear', phrase: 'Clear' },
  { id: '0', digit: '0' },
  { id: 'erase', phrase: 'Erase' },
];

type Props = { value: string; length: number; onChange: (value: string) => void; hidden?: boolean; group?: number | number[] };

/** A number and the large pad that writes it. `hidden` shows dots, for a PIN. */
export function NumberEntry({ value, length, onChange, hidden, group }: Props) {
  const { t } = useLanguage();
  const press = ({ digit, phrase }: Key) => {
    if (digit) onChange((value + digit).slice(0, length));
    else onChange(phrase === 'Clear' ? '' : value.slice(0, -1));
  };
  const breaks = group === undefined ? [] : [group].flat();
  const digits = value.split('').map((d, i) => (breaks.includes(i) ? ` ${d}` : d)).join('');
  return (
    <View style={{ gap: 10 }}>
      <Text accessibilityLiveRegion="polite" aria-label={hidden ? String(value.length) : value.split('').join(' ')} style={styles.value}>
        {(hidden ? '•'.repeat(value.length) : digits) || '–'}
      </Text>
      <View style={styles.pad}>
        {keys.map((key) => (
          <Pressable key={key.id} role="button" onPress={() => press(key)} style={({ pressed }) => [styles.key, pressed && styles.pressed]}>
            <Text style={key.digit ? styles.digit : styles.word}>{key.digit ?? t(key.phrase!)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  value: { fontFamily: fonts.heading, fontSize: 44, lineHeight: 58, color: colors.ink, textAlign: 'center' },
  pad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  key: { width: '31.5%', minHeight: 62, borderRadius: 16, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: colors.lamp },
  digit: { fontFamily: fonts.strong, fontSize: 30, lineHeight: 40, color: colors.ink },
  word: { fontFamily: fonts.medium, fontSize: 19, lineHeight: 27, color: colors.ink },
});
