import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useMessage } from '@/components/message';
import { Text } from '@/components/text';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { newFlats } from '@/data/setup';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';

export default function SetupFlatsScreen() {
  const { t } = useLanguage();
  const { setupWork, flats } = useSession();
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const all = flats ?? newFlats;
  const blocks = [...new Set(all.map((f) => f.slice(0, f.lastIndexOf('-'))))];
  const show = useMessage();
  const agree = async () => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    if (await setupWork.confirmFlats()) return goBack();
    setBusy(false);
    setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
  };
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{problem}</Problem>
          <Button label={t(busy ? 'Please wait' : 'Yes, these are right')} onPress={agree} />
          <Button kind="other" label={t('No. Call Nestly')} onPress={() => show(t('Your phone will ring the Nestly team.'))} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('Are these your flats?')}</Heading>
      <Body>{t('{0} flats in all', all.length)}</Body>
      <View>
        {blocks.map((name) => {
          const inBlock = all.filter((f) => f.startsWith(`${name}-`));
          return (
            <View key={name} style={styles.block}>
              <Text style={styles.name}>{t('Block {0}', name)}</Text>
              <Body>{t('{0} flats', inBlock.length)}</Body>
              <Body>{t('{0} to {1}', inBlock[0], inBlock[inBlock.length - 1])}</Body>
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 14 },
  name: { fontFamily: fonts.strong, fontSize: 24, lineHeight: 33, color: colors.ink },
});
