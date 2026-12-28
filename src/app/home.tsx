import { router } from 'expo-router';
import { View } from 'react-native';

import { AreaSwitch } from '@/components/area-switch';
import { HelpBar, Tile, Tiles } from '@/components/home-parts';
import { HomeScene } from '@/components/scenes';
import { ownStates, stepPhrases } from '@/components/problem-row';
import { Body, Heading, LanguageButton, ListRow, NowCard, Screen } from '@/components/ui';
import { comingBookings, isOwnBooking } from '@/data/hall';
import { ownMove } from '@/data/moving';
import { startOf, unreadNotices } from '@/data/notices';
import { ownProblems, problemTitles, stateOf } from '@/data/problems';
import { expectedName, expectedToday, whoAndWhy } from '@/data/visits';
import { usesWater, waterNote } from '@/data/water';
import { useLanguage } from '@/i18n/language';
import { formatRupees, greeting, isToday, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { useCall } from '@/use-call';

export default function HomeScreen() {
  const { t, day, clock } = useLanguage();
  const { person, access, guests, expected: others, parcels, helpers, payment, home, societyName, receipt, extras, alerts } = useSession();
  const call = useCall();
  if (!person || !home) return null;

  const { due, visitor, secretaryName, newHere } = home;
  /** Nobody needs to ring themselves. */
  const canRing = home.phones?.secretary !== person.phone;
  const waiting = visitor;
  const atHome = !person.livesElsewhere;
  const pay = () => router.push('/pay');
  const expected = [...guests.filter((g) => isToday(g.madeAt)).map((g) => g.name), ...expectedToday(others).map((e) => expectedName(t, e))];
  const cameToday = helpers.filter((h) => h.cameToday);
  const hall = comingBookings(extras, todayIso()).find((b) => isOwnBooking(person, b) && b.state !== 'cancelled');
  const move = ownMove(extras, person);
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
    <NowCard title={t('Someone is at the gate')} detail={whoAndWhy(t, waiting)} action={t('See who it is')} onPress={() => router.push('/visitor')} />
  ) : due && payment === 'opened' ? (
    // They left the payment app without answering. Asking to pay again could make them pay twice.
    <NowCard title={t('Did the payment go through?')} detail={t('Your payment app shows a tick when it does.')} action={t('Tell us')} onPress={pay} />
  ) : due && payment === 'missing' ? (
    <NowCard title={t('We could not find your payment')} detail={t('Please do not pay again yet.')} action={t('See what to do')} onPress={pay} />
  ) : alerts.offer ? (
    <NowCard title={t(person.livesElsewhere ? 'Know when there is a bill or notice' : 'Know when someone is at the gate')} detail={t('Your phone can tell you, even when Nestly is closed.')} action={t('See how')} onPress={() => router.push('/alerts')} />
  ) : due && !payment ? (
    <NowCard title={t('Maintenance is due')} detail={t('{0} by {1}', formatRupees(due.amount), day(due.by))} action={t('Pay {0}', formatRupees(due.amount))} onPress={pay} other={{ label: t('I have already paid'), onPress: () => router.push('/pay?already=yes') }} />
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
            <HomeScene short label={t('Your building, with your window lit')} visitorWaiting={!!waiting} />
            <LanguageButton onPress={() => router.push('/me')} />
          </View>
        </>
      }
      footer={<HelpBar onEmergency={() => router.push('/emergency')} onGuard={() => call('guard')} />}>
      <View>
        <Heading style={{ fontSize: 30, lineHeight: 40 }}>{t(greeting(new Date().getHours()), person.name)}</Heading>
        <Body style={{ fontSize: 19, lineHeight: 27 }}>{t('{0}, {1}', person.flat, societyName)}</Body>
      </View>
      {now}
      <Tiles>
        {atHome && <Tile icon="guest" label={t('I am expecting someone')} note={expected.join(', ')} onPress={() => router.push(expected.length ? '/guests' : '/coming')} />}
        {atHome && <Tile icon="help" label={t('Daily help')} note={cameToday.length ? t('{0} came', cameToday.map((h) => h.name).join(', ')) : undefined} onPress={() => router.push(helpers.length ? '/helpers' : '/helper-kind')} />}
        {access.shared && <Tile icon="broken" label={t('Something is broken')} note={latest && t(ownStates[stateOf(latest)])} onPress={() => router.push(problems.length ? '/problems' : '/problem-kind')} />}
        <Tile icon="bill" label={t('Maintenance')} note={maintenance()} onPress={pay} />
      </Tiles>
      <View>
        {newHere.length > 0 && <ListRow icon="who" label={t('New in your home: {0}', newHere.join(', '))} note={canRing ? t('Not right? Call {0}', secretaryName) : undefined} onPress={() => (canRing ? call('secretary') : router.push('/residents'))} />}
        {move && <ListRow icon="leave" label={t('Moving out')} note={t('Last day: {0}', day(move.lastDay))} onPress={() => router.push('/moving')} />}
        {!!parcels.length && <ListRow icon="parcel" label={t('Parcels at the gate')} note={parcels.map((p) => p.name).join(', ')} onPress={() => router.push('/parcels')} />}
        {access.shared && <ListRow icon="notice" label={t('Notices')} note={unread && !noticeFirst ? startOf(unread) : undefined} onPress={() => router.push('/notices')} />}
        {access.shared && usesWater(extras.water) && <ListRow icon="water" label={t('Water')} note={waterNote(t, clock, extras.water)} onPress={() => router.push('/water')} />}
        {atHome && <ListRow icon="who" label={t('Who came to my home')} onPress={() => router.push('/who-came')} />}
        {access.accounts && <ListRow icon="book" label={t('Society accounts')} onPress={() => router.push('/accounts')} />}
        {!alerts.offer && (alerts.state === 'off' || alerts.state === 'blocked') && <ListRow icon="bell" label={t('Alerts on this phone')} note={t('Off')} onPress={() => router.push('/alerts')} />}
        {extras.hall.on && <ListRow icon="hall" label={t('Community hall')} note={hall && t(hall.state === 'asked' ? 'Waiting for an answer' : hall.state === 'booked' ? 'Booked' : 'Not possible')} onPress={() => router.push('/hall')} />}
        {access.shared && <ListRow icon="safe" label={t('Safety')} onPress={() => router.push('/safety')} />}
        {canRing && <ListRow icon="phone" label={t('Call {0}', secretaryName)} onPress={() => call('secretary')} />}
      </View>
    </Screen>
  );
}
