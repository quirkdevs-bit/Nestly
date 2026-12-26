import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { problemTitles, stateOf } from '@/data/problems';
import type { Problem, ProblemState } from '@/data/types';
import { useLanguage } from '@/i18n/language';
import type { Phrase } from '@/i18n/translate';
import { colors, fonts } from '@/theme';
import { Text } from './text';
import { Icon } from './ui';

/** Each change, in the order it happened. */
export const stepPhrases = { new: 'The committee was told', coming: 'Someone is coming to fix it', fixed: 'It is fixed', again: 'It is still broken' } as const satisfies Record<ProblemState, Phrase>;
/** Where a report stands, for the flat that made it. */
export const ownStates = { new: 'Waiting for an answer', coming: 'Being fixed', fixed: 'Fixed', again: 'Waiting for an answer' } as const satisfies Record<ProblemState, Phrase>;
/** The same, for the committee. */
const states = { new: 'New', coming: 'Being fixed', fixed: 'Fixed', again: 'It is still broken' } as const satisfies Record<ProblemState, Phrase>;

/** One report in a list. `all` is the committee's list, which says whose it is. */
export function ProblemRow({ problem, all }: { problem: Problem; all?: boolean }) {
  const { t, when } = useLanguage();
  const state = stateOf(problem);
  const urgent = all && (state === 'new' || state === 'again');
  return (
    <Pressable
      role="button"
      onPress={() => router.push({ pathname: '/problem', params: { id: problem.id } })}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={styles.title}>{t(problemTitles[problem.kind])}</Text>
        {all && <Text style={styles.small}>{t('{0}, {1}', problem.flat, problem.name)}</Text>}
        {!!problem.words && <Text numberOfLines={2} style={styles.small}>{problem.words}</Text>}
        <Text style={styles.small}>{when(problem.steps[0].at)}</Text>
        <Text style={[styles.small, styles.state, urgent && { color: colors.clay }]}>{t(all ? states[state] : ownStates[state])}</Text>
      </View>
      <Icon name="next" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontFamily: fonts.strong, fontSize: 21, lineHeight: 29, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 19, lineHeight: 27, color: colors.muted },
  state: { fontFamily: fonts.strong, color: colors.ink },
});
