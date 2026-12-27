import { LanguageChoice } from '@/components/language-choice';
import { BackButton, Screen } from '@/components/ui';
import { goBack } from '@/go-back';

/** Language before the page about privacy is agreed to, and for a gate phone before a guard has started their shift. */
export default function ChooseLanguageScreen() {
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <LanguageChoice onChosen={goBack} />
    </Screen>
  );
}
