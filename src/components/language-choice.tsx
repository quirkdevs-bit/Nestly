import { View } from 'react-native';

import { useLanguage } from '@/i18n/language';
import { languages, translate } from '@/i18n/translate';
import { Choice, Heading } from './ui';

export function LanguageChoice({ onChosen }: { onChosen: () => void }) {
  const { language, setLanguage } = useLanguage();
  return (
    <View style={{ gap: 16 }}>
      <View>
        {(['as', 'bn', 'hi', 'en'] as const).map((l) => (
          <Heading key={l} style={{ fontSize: 28, lineHeight: 37 }}>
            {translate(l, 'Choose your language')}
          </Heading>
        ))}
      </View>
      <View style={{ gap: 12 }}>
        {languages.map(({ id, name }) => (
          <Choice
            key={id}
            label={name}
            style={{ minHeight: 66 }}
            chosen={id === language}
            onPress={() => {
              setLanguage(id);
              onChosen();
            }}
          />
        ))}
      </View>
    </View>
  );
}
