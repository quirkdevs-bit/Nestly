import { StyleSheet, View } from 'react-native';

import { formatRupees } from '@/i18n/translate';
import { colors, fonts } from '@/theme';
import { Text } from './text';

/** What an amount is made of, one part on each line. */
export function Amounts({ parts }: { parts: { label: string; amount: number }[] }) {
  return (
    <View>
      {parts.map(({ label, amount }) => (
        <View key={label} style={styles.row}>
          <Text style={styles.label}>{label}</Text>
          <Text style={styles.amount}>{formatRupees(amount)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { flex: 1, fontFamily: fonts.body, fontSize: 21, lineHeight: 29, color: colors.ink },
  amount: { fontFamily: fonts.strong, fontSize: 21, lineHeight: 29, color: colors.ink },
});
