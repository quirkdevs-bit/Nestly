import { useState } from 'react';

import { NumberEntry } from '@/components/keypad';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useExpect } from '@/use-expect';

/** Without its number any cab could come in, so it is always asked for. */
export default function ComingCabScreen() {
  const { t } = useLanguage();
  const [plate, setPlate] = useState('');
  const { busy, problem, setProblem, expect } = useExpect();
  const send = expect({ reason: 'Cab', company: null, plate, answer: 'in' });
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t(busy ? 'Please wait' : 'Let this cab in')} onPress={() => (plate.length === 4 ? send() : setProblem(t('The number needs 4 digits.')))} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('What are the last 4 digits of the cab’s number?')}</Heading>
      <Body>{t('Your cab app shows the number once a cab is found.')}</Body>
      <NumberEntry
        value={plate}
        length={4}
        onChange={(next) => {
          setPlate(next);
          setProblem('');
        }}
      />
    </Screen>
  );
}
