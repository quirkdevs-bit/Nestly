import { View } from 'react-native';

import { Body, Heading } from '@/components/ui';
import { privacyPage } from '@/data/privacy';
import { useLanguage } from '@/i18n/language';
import { colors } from '@/theme';

export function PrivacyPage({ who }: { who: 'resident' | 'guard' }) {
  const { t } = useLanguage();
  return privacyPage[who].map(({ title, lines }) => (
    <View key={title} style={{ gap: 12, marginTop: 10 }}>
      <Heading style={{ fontSize: 26, lineHeight: 36 }}>{t(title)}</Heading>
      {lines.map((line) => (
        <Body key={line} style={{ fontSize: 20, lineHeight: 30, color: colors.ink }}>
          {t(line)}
        </Body>
      ))}
    </View>
  ));
}
