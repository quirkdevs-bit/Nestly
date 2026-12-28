import { router } from 'expo-router';

import { LanguageChoice } from '@/components/language-choice';
import { BackButton, Body, Button, Footer, ListRow, Screen } from '@/components/ui';
import { ownMove } from '@/data/moving';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';

/** Language, who is signed in, moving out, a lost phone, and signing out. */
export default function MeScreen() {
  const { t, day } = useLanguage();
  const { person, gate, guard, access, signOut, gateWork, extras } = useSession();
  const move = person && ownMove(extras, person);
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
      {person && access.shared && !person.livesElsewhere && <ListRow label={t('I am moving out')} note={move ? t('Last day: {0}', day(move.lastDay)) : undefined} onPress={() => router.push(move ? '/moving' : '/moving-who')} />}
      {person && <ListRow label={t('I lost a phone')} onPress={() => router.push('/lost-phone')} />}
      <ListRow label={t('Privacy')} onPress={() => router.push('/privacy')} />
    </Screen>
  );
}
