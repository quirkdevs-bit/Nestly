import { type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { useLanguage } from '@/i18n/language';
import { fontFor, Text } from './text';
import { colors, fonts, MAX_WIDTH } from '@/theme';

const iconPaths = {
  phone: 'M6 3h3l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z',
  next: 'M9 5l7 7-7 7',
  back: 'M15 5l-7 7 7 7',
  tick: 'M4 12.5l5 5L20 6.5',
  cross: 'M6 6l12 12M18 6L6 18',
  parcel: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8M8 6l8 4',
  guest: 'M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-4 2.8-6 6.5-6 1.5 0 2.8.3 3.9 1M14.5 18.5l2.3 2.3L21 16.5',
  help: 'M15.5 3l-4 8.5M7.5 11.5l8 3.5M7.5 11.5c-.5 3-2 5.500-4 7l9.500 2.500c1.300-1.500 2.200-3.600 2.500-6M8 19.500l1.500-3M12 21l1-3.500',
  broken: 'M20 7.200a4.800 4.800 0 0 1-6.400 5.700L6.800 19.700a1.900 1.900 0 0 1-2.700-2.700l6.900-6.800A4.800 4.800 0 0 1 16.800 4l-2.900 2.900.5 2.700 2.700.5z',
  bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 7.500h6M9 10.500h6M9.500 7.500c4 0 4 5 0 5l4 3.500',
  notice: 'M4 10v4h3l9 4.500V5.500L7 10zM8 14.500l1.200 5h2.300l-1-4M19 9.500a4 4 0 0 1 0 5',
  who: 'M5 21V4h10v17M3 21h18M12 12.500v.01M15 8h4v13',
  leave: 'M13 4H5v16h8M10 12h11M17 8l4 4-4 4',
  book: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12M9 8h6',
  water: 'M12 3.500c3.500 4.200 6 7.300 6 10.500a6 6 0 0 1-12 0c0-3.200 2.500-6.300 6-10.500zM9 14.500a3 3 0 0 0 3 3',
  hall: 'M3 20h18M5 20v-9M19 20v-9M3 11l9-6 9 6zM10 20v-5h4v5',
  safe: 'M12 3l7.500 2.800v5.700c0 4.500-3 7.800-7.500 9.500-4.500-1.700-7.500-5-7.500-9.500V5.800zM8.500 12l2.500 2.500 4.500-4.700',
  alarm: 'M12 4l9 16H3zM12 10v4.500M12 17.300v.01',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
};

export type IconName = keyof typeof iconPaths;

export function Icon({ name, color = colors.ink, size = 22 }: { name: IconName; color?: string; size?: number }) {
  return (
    <View aria-hidden importantForAccessibility="no">
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
        <Path d={iconPaths[name]} />
      </Svg>
    </View>
  );
}

/** One screen: everything above scrolls, so large text never hides a button; `footer` stays in reach. */
export function Screen({ scene, children, footer, color }: { scene?: ReactNode; children: ReactNode; footer?: ReactNode; color?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top }, !!color && { backgroundColor: color }]}>
      <View style={styles.column}>
        <ScrollView style={styles.fill} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {scene}
          <View style={styles.content}>{children}</View>
        </ScrollView>
        {footer}
        <View style={{ height: insets.bottom }} />
      </View>
    </View>
  );
}

export const Footer = ({ children }: { children: ReactNode }) => <View style={styles.footer}>{children}</View>;

export function Heading({ children, style, role = 'heading' }: { children: ReactNode; style?: StyleProp<TextStyle>; role?: 'heading' | 'none' }) {
  return (
    <Text role={role} style={[styles.heading, style]}>
      {children}
    </Text>
  );
}

export function Body({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.body, style]}>{children}</Text>;
}

/** Shown and read aloud when something needs correcting. */
export function Problem({ children }: { children: string }) {
  return children ? (
    <Text role="alert" accessibilityLiveRegion="assertive" style={styles.problem}>
      {children}
    </Text>
  ) : null;
}

/** `icon` stands beside the words, never instead of them. */
type ButtonProps = { label: string; onPress: () => void; kind?: 'main' | 'other' | 'light'; big?: boolean; icon?: 'tick' | 'cross' | 'parcel' | 'water' };

const iconColors = { tick: colors.green, cross: colors.clay, parcel: colors.ink, water: colors.green } as const;

export function Button({ label, onPress, kind = 'main', big, icon }: ButtonProps) {
  const main = kind === 'main';
  return (
    <Pressable role="button" onPress={onPress} style={({ pressed }) => [styles.button, styles[kind], big && styles.big, pressed && styles.pressed]}>
      {icon && <Icon name={icon} color={main ? colors.white : iconColors[icon]} size={30} />}
      <Text style={[styles.buttonText, main && { color: colors.white, fontFamily: fonts.strong }, big && { fontSize: 25, lineHeight: 32 }]}>{label}</Text>
    </Pressable>
  );
}

export function BackButton({ onPress, label }: { onPress: () => void; label?: string }) {
  const { t } = useLanguage();
  return (
    <Pressable role="button" onPress={onPress} style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
      <Icon name="back" size={26} />
      <Text style={styles.backText}>{label ?? t('Go back')}</Text>
    </Pressable>
  );
}

/** One line in the plain list on a home screen. */
export function ListRow({ icon, label, note, onPress }: { icon?: IconName; label: string; note?: string; onPress: () => void }) {
  return (
    <Pressable role="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {icon && <Icon name={icon} color={colors.green} size={28} />}
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        {!!note && <Text style={styles.rowNote}>{note}</Text>}
      </View>
      <Icon name="next" />
    </Pressable>
  );
}

/** The one thing that needs this person now. */
export function NowCard({ title, detail, action, onPress, other }: { title: string; detail: string; action?: string; onPress?: () => void; other?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.now}>
      <Text style={styles.nowTitle}>{title}</Text>
      <Text style={styles.nowDetail}>{detail}</Text>
      {action && onPress && (
        <View style={{ marginTop: 10, gap: 10 }}>
          <Button label={action} onPress={onPress} />
          {other && <Button kind="other" label={other.label} onPress={other.onPress} />}
        </View>
      )}
    </View>
  );
}

/** Says what was just done, with a way to take it back. */
/** Without `onUndo` it only says what was done. */
export function UndoBar({ text, onUndo }: { text: string; onUndo?: () => void }) {
  const { t } = useLanguage();
  return (
    <View style={styles.undo}>
      <Text role="status" accessibilityLiveRegion="polite" style={styles.undoText}>
        {text}
      </Text>
      {onUndo && (
        <Pressable role="button" onPress={onUndo} style={({ pressed }) => [styles.undoButton, pressed && styles.pressed]}>
          <Text style={styles.undoLabel}>{t('Undo')}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** A labelled box to write in. */
type FieldProps = { label: string; value: string; onChange: (value: string) => void; onDone?: () => void; kind?: 'name' | 'search' | 'address' | 'note' };

export function TextField({ label, value, onChange, onDone, kind = 'name' }: FieldProps) {
  const note = kind === 'note';
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        aria-label={label}
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onDone}
        maxLength={note ? 300 : 60}
        multiline={note}
        autoFocus={kind !== 'search' && !note}
        autoComplete="off"
        autoCorrect={note}
        autoCapitalize={kind === 'address' ? 'none' : note ? 'sentences' : 'words'}
        keyboardType={kind === 'address' ? 'email-address' : 'default'}
        returnKeyType={note ? 'default' : kind === 'search' ? 'search' : 'next'}
        style={[styles.field, note && styles.note, { fontFamily: fontFor(value, fonts.medium) }]}
      />
    </View>
  );
}

export type CallAction = { label: string; onPress: () => void };

/** Phoning a person is always one tap away. */
export function CallBar({ calls }: { calls: CallAction[] }) {
  return (
    <View style={styles.callBar}>
      {calls.map(({ label, onPress }, i) => (
        <Pressable key={label} role="button" onPress={onPress} style={({ pressed }) => [styles.call, i > 0 && styles.callDivider, pressed && styles.pressed]}>
          <Icon name="phone" />
          <Text style={styles.callText}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Large choices, one of which may already be chosen. */
export function Choice({ label, spoken, chosen, small, onPress, style }: { label: string; spoken?: string; chosen?: boolean; small?: boolean; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      role="button"
      aria-label={spoken}
      aria-selected={chosen}
      onPress={onPress}
      style={({ pressed }) => [styles.choice, chosen && { backgroundColor: colors.green }, style, pressed && styles.pressed]}>
      <Text style={[styles.choiceText, small && { fontSize: 19, lineHeight: 27 }, chosen && { color: colors.white }]}>{label}</Text>
    </Pressable>
  );
}

export function LanguageButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable role="button" aria-label="ভাষা / भाषा / Language" onPress={onPress} style={({ pressed }) => [styles.language, pressed && styles.pressed]}>
      <Text style={styles.languageText}>
        {'ভাষা / '}
        <Text style={styles.languageText}>भाषा</Text>
        {' / Language'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, alignItems: 'center' },
  column: { flex: 1, width: '100%', maxWidth: MAX_WIDTH },
  fill: { flex: 1 },
  scroll: { flexGrow: 1 },
  content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 20, gap: 14 },
  footer: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 20, gap: 14 },
  heading: { fontFamily: fonts.heading, fontSize: 34, lineHeight: 44, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 20, lineHeight: 29, color: colors.muted },
  problem: { fontFamily: fonts.strong, fontSize: 20, lineHeight: 29, color: colors.clay },
  button: { minHeight: 66, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 10, flexDirection: 'row', gap: 12, alignItems: 'center', justifyContent: 'center' },
  main: { backgroundColor: colors.green },
  light: { backgroundColor: colors.white },
  other: { borderWidth: 1.5, borderColor: colors.border },
  big: { minHeight: 78 },
  buttonText: { flexShrink: 1, fontFamily: fonts.medium, fontSize: 22, lineHeight: 29, color: colors.ink, textAlign: 'center' },
  pressed: { opacity: 0.7 },
  back: { alignSelf: 'flex-start', minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: -8, paddingRight: 16 },
  backText: { fontFamily: fonts.medium, fontSize: 20, lineHeight: 28, color: colors.ink },
  row: { minHeight: 60, borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowText: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: 12 },
  rowLabel: { fontFamily: fonts.medium, fontSize: 21, lineHeight: 29, color: colors.ink },
  rowNote: { fontFamily: fonts.body, fontSize: 18, lineHeight: 26, color: colors.muted },
  now: { backgroundColor: colors.lamp, borderRadius: 22, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 20, gap: 4 },
  nowTitle: { fontFamily: fonts.strong, fontSize: 23, lineHeight: 31, color: colors.ink },
  nowDetail: { fontFamily: fonts.body, fontSize: 20, lineHeight: 28, color: colors.lampText },
  undo: { backgroundColor: colors.lamp, borderRadius: 16, paddingLeft: 18, paddingRight: 8, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 8 },
  undoText: { flex: 1, fontFamily: fonts.medium, fontSize: 19, lineHeight: 27, color: colors.ink },
  undoButton: { minHeight: 52, maxWidth: '50%', paddingHorizontal: 12, justifyContent: 'center' },
  undoLabel: { fontFamily: fonts.strong, fontSize: 20, lineHeight: 28, color: colors.green, textDecorationLine: 'underline' },
  fieldLabel: { fontFamily: fonts.strong, fontSize: 20, lineHeight: 28, color: colors.ink },
  field: { minHeight: 70, borderRadius: 16, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 18, fontFamily: fonts.medium, fontSize: 26, color: colors.ink },
  note: { minHeight: 124, paddingVertical: 14, fontSize: 22, lineHeight: 31, textAlignVertical: 'top' },
  callBar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.line },
  call: { flex: 1, minHeight: 64, paddingHorizontal: 8, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  callDivider: { borderLeftWidth: 1, borderLeftColor: colors.line },
  callText: { flexShrink: 1, fontFamily: fonts.medium, fontSize: 19, lineHeight: 26, color: colors.ink },
  choice: { minHeight: 78, borderRadius: 18, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 24, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  choiceText: { fontFamily: fonts.strong, fontSize: 27, lineHeight: 38, color: colors.ink, textAlign: 'center' },
  language: { position: 'absolute', top: 12, left: 12, minHeight: 48, borderRadius: 14, backgroundColor: colors.surface, paddingHorizontal: 16, justifyContent: 'center' },
  languageText: { fontFamily: fonts.strong, fontSize: 18, lineHeight: 26, color: colors.ink },
});
