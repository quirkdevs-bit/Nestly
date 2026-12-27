import { router } from 'expo-router';

import { LanguageChoice } from '@/components/language-choice';
import { BackButton, Body, Button, Footer, ListRow, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';

/** Language, who is signed in, and signing out. */
export default function MeScreen() {
  const { t } = useLanguage();
  const { person, gate, guard, access, signOut, gateWork } = useSession();
  const role = person
    ? t(person.committee ? 'Resident and committee member, {0}' : 'Resident, {0}', person.flat)
    : gate
      ? t('Guard, {0}', t('Gate {0}', gate.number))
      : '';
  return (
    <Screen
      footer={
        <Footer>
          <Body style={{ color: colors.ink }}>
            <Body style={{ color: colors.ink, fontFamily: fonts.strong, fontSize: 23 }}>{person?.name ?? guard?.name ?? ''}</Body>
            {'\n'}
            {role}
          </Body>
          {access.guard && <Button kind="other" label={t('End my shift')} onPress={gateWork.endShift} />}
          {!!person && <Button kind="other" label={t('Sign out')} onPress={signOut} />}
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <LanguageChoice onChosen={goBack} />
      <ListRow label={t('Privacy')} onPress={() => router.push('/privacy')} />
    </Screen>
  );
}
