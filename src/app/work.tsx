import { router } from 'expo-router';
import { View } from 'react-native';

import { BackButton, Heading, ListRow, Screen } from '@/components/ui';
import { heldCredits } from '@/data/credits';
import { nextBills } from '@/data/bills';
import { requestsToAnswer } from '@/data/hall';
import { unansweredProblems } from '@/data/problems';
import { fireStanding, safetyAlerts } from '@/data/safety';
import { movesToConfirm, openMoves } from '@/data/moving';
import { listAsksToAnswer } from '@/data/list-asks';
import { getGuards, getPeople, joinAsksToAnswer } from '@/data/sample';
import { isReady } from '@/data/statements';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { todayIso } from '@/i18n/translate';
import { useSession } from '@/session';

/** Everything the committee does besides checking payments. Grows as each part is built. */
export default function WorkScreen() {
  const { t } = useLanguage();
  const { person, setup, billing, extras, access, privacy } = useSession();
  if (!person) return null;
  const today = todayIso();
  const alerts = safetyAlerts(extras, person, today).length;
  const fire = fireStanding(extras, today).state;
  const requests = requestsToAnswer(extras, person, today).length;
  const broken = unansweredProblems(extras, person).length;
  const joining = joinAsksToAnswer(setup, person).length;
  const listing = listAsksToAnswer(setup, person).length;
  const moves = openMoves(extras, person);
  const leaving = movesToConfirm(extras, person, today).length;
  const held = heldCredits(extras, person);
  const toPay = held.filter((c) => !c.paidBack).length;
  const note = (people: { id: string }[]) => {
    const stopped = people.filter((p) => privacy.stopped(p.id)).length;
    return stopped ? t('{0} stopped using Nestly', stopped) : undefined;
  };
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Committee work')}</Heading>
      <View>
        {billing && <ListRow label={t('Monthly bills')} note={nextBills(billing.last, today).ready ? t('To send') : undefined} onPress={() => router.push('/bills')} />}
        {access.payments && <ListRow label={t('Checked payments')} onPress={() => router.push('/checked')} />}
        <ListRow label={t('Add an expense')} onPress={() => router.push('/expense-amount')} />
        <ListRow label={t('Monthly statements')} note={isReady(extras, today) ? t('One to make') : undefined} onPress={() => router.push('/statements')} />
        <ListRow label={t('Broken things')} note={broken ? t('{0} to answer', broken) : undefined} onPress={() => router.push('/problems-all')} />
        <ListRow label={t('Safety')} note={alerts ? t('{0} need care', alerts) : undefined} onPress={() => router.push('/safety')} />
        <ListRow label={t('Fire safety')} note={fire === 'care' ? t('Needs attention') : undefined} onPress={() => router.push('/fire')} />
        <ListRow label={t('Water')} onPress={() => router.push('/water')} />
        <ListRow label={t('Notices')} onPress={() => router.push('/notices')} />
        {extras.hall.on && <ListRow label={t('Community hall')} note={requests ? t('{0} to answer', requests) : undefined} onPress={() => router.push('/hall')} />}
        {listing > 0 && <ListRow label={t('New people and numbers')} note={t('{0} to answer', listing)} onPress={() => router.push('/second-yes')} />}
        {joining > 0 && <ListRow label={t('New committee members')} note={t('{0} to answer', joining)} onPress={() => router.push('/join')} />}
        {moves.length > 0 && <ListRow label={t('Moving out')} note={leaving ? t('{0} to confirm', leaving) : t('{0} later', moves.length)} onPress={() => router.push('/move-outs')} />}
        <ListRow label={t('People')} note={note(getPeople(person, setup))} onPress={() => router.push('/residents')} />
        <ListRow label={t('Guards')} note={note(getGuards(person, setup))} onPress={() => router.push('/guards')} />
        <ListRow label={t('Visitors each day')} onPress={() => router.push('/visitor-days')} />
        {held.length > 0 && <ListRow label={t('Money to pay back')} note={toPay ? t('{0} to pay back', toPay) : undefined} onPress={() => router.push('/pay-backs')} />}
        <ListRow label={t('App settings')} onPress={() => router.push('/settings')} />
      </View>
    </Screen>
  );
}
