import { router } from 'expo-router';
import { View } from 'react-native';

import { AreaSwitch } from '@/components/area-switch';
import { HomeScene } from '@/components/scenes';
import { ownStates, stepPhrases } from '@/components/problem-row';
import { Button, CallBar, Heading, LanguageButton, ListRow, NowCard, Screen } from '@/components/ui';
import { comingBookings, isOwnBooking } from '@/data/hall';
import { startOf, unreadNotices } from '@/data/notices';
import { ownProblems, problemTitles, stateOf } from '@/data/problems';
import { useLanguage } from '@/i18n/language';
import { formatRupees, greeting, isToday, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { useCall } from '@/use-call';

export default function HomeScreen() {
  const { t, day } = useLanguage();
  const { person, access, guests, parcels, helpers, payment, home, receipt, extras, alerts } = useSession();
  const call = useCall();
  if (!person || !home) return null;

  const { due, visitor, secretaryName } = home;
  const waiting = visitor;
  const pay = () => router.push('/pay');
  const expected = guests.filter((g) => isToday(g.madeAt));
  const cameToday = helpers.filter((h) => h.cameToday);
  const hall = comingBookings(extras, todayIso()).find((b) => isOwnBooking(person, b) && b.state !== 'cancelled');
  const problems = ownProblems(extras, person);
  const news = problems.find((p) => !p.seen);
  const latest = news ?? problems.find((p) => stateOf(p) !== 'fixed');
  const [unread] = unreadNotices(extras, person);
  const noticeFirst = !waiting && !alerts.offer && !(due && (!payment || payment === 'opened' || payment === 'missing')) && !news;

  const maintenance = () => {
    if (!due) return receipt ? t('Paid') : undefined;
    if (payment === 'opened') return undefined;
    return payment === 'paid' || payment === 'unsure' ? t('Being checked') : t('{0} due', formatRupees(due.amount));
  };

  // Only one thing is asked at a time: a person at the gate comes before money.
  const now = waiting ? (
    <NowCard title={t('Someone is at the gate')} detail={waiting.reason === 'Repair' ? t('{0}, for a repair', waiting.name) : t('{0}, {1}', waiting.name, t(waiting.reason))} action={t('See who it is')} onPress={() => router.push('/visitor')} />
  ) : due && payment === 'opened' ? (
    // They left the payment app without answering. Asking to pay again could make them pay twice.
    <NowCard title={t('Did the payment go through?')} detail={t('Your payment app shows a tick when it does.')} action={t('Tell us')} onPress={pay} />
  ) : due && payment === 'missing' ? (
    <NowCard title={t('We could not find your payment')} detail={t('Please do not pay again yet.')} action={t('See what to do')} onPress={pay} />
  ) : alerts.offer ? (
    <NowCard title={t(person.livesElsewhere ? 'Know when there is a bill or notice' : 'Know when someone is at the gate')} detail={t('Your phone can tell you, even when Nestly is closed.')} action={t('See how')} onPress={() => router.push('/alerts')} />
  ) : due && !payment ? (
    <NowCard title={t('Maintenance is due')} detail={t('{0} by {1}', formatRupees(due.amount), day(due.by))} action={t('Pay {0}', formatRupees(due.amount))} onPress={pay} />
  ) : news ? (
    <NowCard title={t(stepPhrases[stateOf(news)])} detail={t(problemTitles[news.kind])} action={t('See it')} onPress={() => router.push({ pathname: '/problem', params: { id: news.id } })} />
  ) : unread ? (
    <NowCard title={t('A new notice')} detail={startOf(unread)} action={t('Read it')} onPress={() => router.push('/notices')} />
  ) : (
    <NowCard title={t('Nothing needs you today')} detail={t('We will tell you if something does.')} />
  );

  return (
    <Screen
      scene={
        <>
          <AreaSwitch current="home" />
          <View>
            <HomeScene label={t('Your building, with your window lit')} visitorWaiting={!!waiting} />
            <LanguageButton onPress={() => router.push('/me')} />
          </View>
        </>
      }
      footer={
        <>
          <View style={{ paddingHorizontal: 24, paddingVertical: 10 }}>
            <Button kind="urgent" label={t('Emergency')} onPress={() => router.push('/emergency')} />
          </View>
          <CallBar
            calls={[
              { label: t('Call the guard'), urgent: true, onPress: () => call('guard') },
              // Nobody needs to ring themselves.
              ...(home?.phones?.secretary === person.phone ? [] : [{ label: t('Call {0}', secretaryName), onPress: () => call('secretary') }]),
            ]}
          />
        </>
      }>
      <Heading>{t(greeting(new Date().getHours()), person.name)}</Heading>
      {now}
      <View>
        {!!parcels.length && <ListRow label={t('Parcels at the gate')} note={parcels.map((p) => p.name).join(', ')} onPress={() => router.push('/parcels')} />}
        {access.shared && <ListRow label={t('Notices')} note={unread && !noticeFirst ? startOf(unread) : undefined} onPress={() => router.push('/notices')} />}
        <ListRow label={t('Maintenance')} note={maintenance()} onPress={pay} />
        {access.accounts && <ListRow label={t('Society accounts')} onPress={() => router.push('/accounts')} />}
        {access.shared && <ListRow label={t('Something is broken')} note={latest && t(ownStates[stateOf(latest)])} onPress={() => router.push(problems.length ? '/problems' : '/problem-kind')} />}
        {!person.livesElsewhere && (
          <ListRow
            label={t('I am expecting someone')}
            note={expected.map((g) => g.name).join(', ')}
            onPress={() => router.push(expected.length ? '/guests' : '/guest-name')}
          />
        )}
        {!person.livesElsewhere && (
          <ListRow
            label={t('Daily help')}
            note={cameToday.length ? t('Came today: {0}', cameToday.map((h) => h.name).join(', ')) : undefined}
            onPress={() => router.push(helpers.length ? '/helpers' : '/helper-kind')}
          />
        )}
        {!alerts.offer && (alerts.state === 'off' || alerts.state === 'blocked') && <ListRow label={t('Alerts on this phone')} note={t('Off')} onPress={() => router.push('/alerts')} />}
        {extras.hall.on && <ListRow label={t('Community hall')} note={hall && t(hall.state === 'asked' ? 'Waiting for an answer' : hall.state === 'booked' ? 'Booked' : 'Not possible')} onPress={() => router.push('/hall')} />}
        {access.shared && <ListRow label={t('Safety')} onPress={() => router.push('/safety')} />}
      </View>
    </Screen>
  );
}
