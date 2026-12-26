import { LanguageChoice } from '@/components/language-choice';
import { BackButton, Screen } from '@/components/ui';
import { goBack } from '@/go-back';

/** Language for a gate phone before a guard has started their shift. */
export default function GateLanguageScreen() {
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <LanguageChoice onChosen={goBack} />
    </Screen>
  );
}
