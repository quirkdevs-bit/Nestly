import { router } from 'expo-router';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { dueText, placeOf, safetyState } from '@/data/safety';
import type { SafetyItem } from '@/data/types';
import { useLanguage } from '@/i18n/language';
import { todayIso } from '@/i18n/translate';
import { colors, fonts } from '@/theme';
import { Text } from './text';
import { Icon } from './ui';

/** One line of a safety list: a title, and lines below it. It opens something only with `onPress`. */
export function SafetyLine({ title, lines, urgent, onPress }: { title: string; lines: string[]; urgent?: boolean; onPress?: () => void }) {
  const words: ReactNode = (
    <>
      <Text style={styles.title}>{title}</Text>
      {lines.map((line, i) => (
        <Text key={i} style={[styles.small, urgent && i === lines.length - 1 && styles.urgent]}>{line}</Text>
      ))}
    </>
  );
  if (!onPress) return <View style={styles.item}>{words}</View>;
  return (
    <Pressable role="button" aria-label={`${[title, ...lines.slice(0, -1)].join(', ')}. ${lines.at(-1)}`} onPress={onPress} style={({ pressed }) => [styles.item, styles.openable, pressed && { opacity: 0.7 }]}>
      <View style={{ flex: 1, gap: 4 }}>{words}</View>
      <Icon name="next" />
    </Pressable>
  );
}

/** One safety check with its date. `from` is the page to come back to once it is changed. */
export function SafetyRow({ item, from, opens }: { item: SafetyItem; from?: 'fire'; opens: boolean }) {
  const { t, day } = useLanguage();
  const today = todayIso();
  return (
    <SafetyLine
      title={t(item.kind)}
      lines={[placeOf(t, item.place), dueText(t, item, today, `${day(item.dueOn)} ${item.dueOn.slice(0, 4)}`)]}
      urgent={safetyState(item, today) !== 'fine'}
      onPress={opens ? () => router.push({ pathname: '/safety-item', params: { id: item.id, from } }) : undefined}
    />
  );
}

const styles = StyleSheet.create({
  item: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 14, gap: 4 },
  openable: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontFamily: fonts.strong, fontSize: 21, lineHeight: 29, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 19, lineHeight: 27, color: colors.muted },
  urgent: { fontFamily: fonts.strong, color: colors.clay },
});
