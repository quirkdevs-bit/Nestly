import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { BackButton, Heading, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { colors, fonts } from '@/theme';

const steps = [
  'Leave at once. Leave your things behind.',
  'Use the stairs, never the lift.',
  'Knock and shout to warn your neighbours.',
  'If there is smoke, stay low and cover your nose with a wet cloth.',
  'Once outside, call 101 or 112. Say the society’s name and the block.',
  'Do not go back in until the fire brigade says it is safe.',
] as const;

export default function SafetyFireScreen() {
  const { t } = useLanguage();
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('What to do in a fire')}</Heading>
      <View>
        {steps.map((step, i) => (
          <View key={step} style={styles.step}>
            <Text style={styles.number}>{i + 1}</Text>
            <Text style={styles.text}>{t(step)}</Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  step: { flexDirection: 'row', gap: 16, borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 14 },
  number: { width: 28, fontFamily: fonts.strong, fontSize: 26, lineHeight: 34, color: colors.green },
  text: { flex: 1, fontFamily: fonts.medium, fontSize: 22, lineHeight: 32, color: colors.ink },
});
