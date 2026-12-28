import { router } from 'expo-router';
import { View } from 'react-native';

import { listAsksToAnswer } from '@/data/list-asks';
import { joinAsksToAnswer } from '@/data/sample';
import { canConfirmUpi, listedNow, oldDuesFor, readyForBills } from '@/data/setup';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { AreaSwitch } from './area-switch';
import { SafetyAlert } from './safety-alert';
import { HomeScene } from './scenes';
import { Body, Heading, LanguageButton, ListRow, NowCard, Screen } from './ui';

/** The committee's home until the first bills go out. Shows the one thing this member can do next. */
export function Starting() {
  const { t } = useLanguage();
  const { person, setup, online } = useSession();
  if (!person) return null;

  const { upi } = setup;
  const joining = joinAsksToAnswer(setup, person).length;
  const listing = listAsksToAnswer(setup, person).length;
  const dues = oldDuesFor(setup, person).length;
  // For trying it out: the other people who can finish what this one can't.
  const other = listedNow(setup).find((p) => p.role === 'committee' && p.id !== person.id && p.flat !== person.flat);

  const card = () => {
    if (!upi) return <NowCard title={t('The society needs a UPI ID')} detail={t('The last one was wrong.')} action={t('Write it')} onPress={() => router.push('/upi')} />;
    if (canConfirmUpi(setup, person)) return <NowCard title={t('Confirm the UPI ID')} detail={t('Another committee member wrote it. Please check it.')} action={t('Check now')} onPress={() => router.push('/upi-check')} />;
    if (dues) return <NowCard title={dues === 1 ? t('1 old due to check') : t('{0} old dues to check', dues)} detail={t('What flats owed before Nestly')} action={t('Check now')} onPress={() => router.push('/old-dues')} />;
    if (readyForBills(setup)) return <NowCard title={t('Ready for the first bills')} detail={t('The UPI ID and the old dues are checked.')} action={t('Monthly bills')} onPress={() => router.push('/bills')} />;
    return (
      <>
        <NowCard
          title={t('Another committee member is needed')}
          detail={upi.confirmedBy ? t('Your own flat has an old due. Someone else must check it.') : t('Someone from another flat must confirm the UPI ID.')}
        />
        {!online && other?.phone && <Body style={{ fontSize: 18, lineHeight: 26 }}>{t('To try it here, sign in as {0} with {1}.', other.name, other.phone)}</Body>}
      </>
    );
  };

  return (
    <Screen
      scene={
        <>
          <AreaSwitch current="committee" />
          <View>
            <HomeScene label={t('Your building, with your window lit')} />
            <LanguageButton onPress={() => router.push('/me')} />
          </View>
        </>
      }>
      <Heading>{t('No bills have gone out yet')}</Heading>
      {card()}
      <SafetyAlert />
      <View>
        {listing > 0 && <ListRow label={t('New people and numbers')} note={t('{0} to answer', listing)} onPress={() => router.push('/second-yes')} />}
        {joining > 0 && <ListRow label={t('New committee members')} note={t('{0} to answer', joining)} onPress={() => router.push('/join')} />}
        <ListRow label={t('Committee work')} onPress={() => router.push('/work')} />
      </View>
    </Screen>
  );
}
