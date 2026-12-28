import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { JoinWaiting } from '@/components/join-waiting';
import { BackButton, Body, Button, Footer, Heading, ListRow, Problem, Screen } from '@/components/ui';
import { creditOf, creditToHold } from '@/data/credits';
import { openMoves } from '@/data/moving';
import { canChangePhone, canMoveOut, canTakeOff, enoughWithout, getPeople, joinAsks, someoneCanAgree } from '@/data/sample';
import { homeKinds } from '@/data/setup';
import { listAsks } from '@/data/list-asks';
import { applyChecks } from '@/data/summary';
import type { ListedPerson } from '@/data/types';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

/** One person: a new number, joining or leaving the committee, and moving out. What happens to the flat's money is said before anything changes. */
export default function ResidentScreen() {
  const { t, day } = useLanguage();
  const { person, online, setup, checks, committee, extras, shared, privacy } = useSession();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const [asking, setAsking] = useState(false);
  const [joining, setJoining] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [done, setDone] = useState<{ name: string; held: number } | null>(null); // They are off the list by then.
  /** Who is being changed. They stay on the screen until it is saved. */
  const [sending, setSending] = useState<ListedPerson | null>(null);
  const [failed, setFailed] = useState(false);
  const once = useOnce();
  if (!person) return null;

  if (done) {
    return (
      <Screen
        footer={
          <Footer>
            {done.held > 0 && <Button label={t('See what to pay back')} onPress={once(() => router.replace('/pay-backs'))} />}
            <Button kind={done.held ? 'other' : 'main'} label={t('Done')} onPress={once(() => router.dismissTo('/residents'))} />
          </Footer>
        }>
        <View style={{ height: 40 }} />
        <Heading style={{ fontSize: 40, lineHeight: 52 }}>{t('{0} has moved out', done.name)}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>
          {done.held ? t('{0} must be paid back to them. It is waiting under “Money to pay back”.', formatRupees(done.held)) : t('They can no longer open Nestly.')}
        </Body>
      </Screen>
    );
  }

  const people = getPeople(person, setup);
  const listed = sending ?? people.find((p) => p.id === id);
  if (!listed?.flat || !listed.phone) return <Redirect href="/residents" />;
  const { name, flat, phone, kind, role } = listed;
  const credit = creditOf(extras, flat);
  /** Sends one change. False, with a line on the screen, when it did not arrive. */
  const send = async <T,>(change: () => Promise<T | false | 'away'>): Promise<T | false> => {
    if (sending) return false;
    setSending(listed);
    setFailed(false);
    const saved = await change();
    setSending(null);
    if (saved && saved !== 'away') return saved as T;
    setFailed(true);
    return false;
  };
  const back = (close: (open: boolean) => void) => () => {
    if (sending) return;
    setFailed(false);
    close(false);
  };
  const problem = <Problem>{failed ? t('Nestly can’t be reached. Check the internet and try again.') : ''}</Problem>;

  if (asking) {
    const held = creditToHold(extras, people.filter((p) => p.id !== id), flat);
    const owed = committee ? (applyChecks(committee, checks).owing.find((o) => o.flat === flat)?.amount ?? 0) : 0;
    const yes = once(async () => {
      const left = await send(() => shared.moveOut(id));
      if (left) setDone({ name, held: left.held });
    });
    return (
      <Screen
        footer={
          <Footer>
            {problem}
            <Button label={t(sending ? 'Please wait' : 'Yes, they have moved out')} onPress={yes} />
            <Button kind="other" label={t('No, they still live here')} onPress={back(setAsking)} />
          </Footer>
        }>
        <BackButton onPress={back(setAsking)} />
        <Heading>{t('Has {0} moved out of {1}?', name, flat)}</Heading>
        <Body style={{ color: colors.ink }}>{t('Nestly will close for them at once. You cannot undo this.')}</Body>
        {owed > 0 && <Body style={{ color: colors.ink }}>{t('{0} still owes {1}. That stays with the flat.', flat, formatRupees(owed))}</Body>}
        {online && !owed && <Body style={{ color: colors.ink }}>{t('If they paid too much, the society must pay it back to them. Nestly will tell you next.')}</Body>}
        {credit > 0 && (
          <Body style={{ color: colors.ink }}>
            {held
              ? t('They paid {0} too much. The society must pay it back to them. The next resident does not get it.', formatRupees(held))
              : t('{0} has {1} credit. It stays with the people still living there.', flat, formatRupees(credit))}
          </Body>
        )}
      </Screen>
    );
  }

  if (joining) {
    const ask = once(async () => {
      if (await send(() => shared.askToJoin(id))) setJoining(false);
    });
    return (
      <Screen
        footer={
          <Footer>
            {problem}
            <Button label={t(sending ? 'Please wait' : 'Yes, ask the committee')} onPress={ask} />
            <Button kind="other" label={t('No, not now')} onPress={back(setJoining)} />
          </Footer>
        }>
        <BackButton onPress={back(setJoining)} />
        <Heading>{t('Should {0} join the committee?', name)}</Heading>
        <Body style={{ color: colors.ink }}>{t('They will see what every flat owes and check payments.')}</Body>
        <Body style={{ color: colors.ink }}>{t('Another committee member, from another flat, must agree first.')}</Body>
      </Screen>
    );
  }

  if (leaving) {
    const off = once(async () => {
      if (await send(() => shared.takeOff(id))) setLeaving(false);
    });
    return (
      <Screen
        footer={
          <Footer>
            {problem}
            <Button label={t(sending ? 'Please wait' : 'Yes, take them off')} onPress={off} />
            <Button kind="other" label={t('No, they stay on it')} onPress={back(setLeaving)} />
          </Footer>
        }>
        <BackButton onPress={back(setLeaving)} />
        <Heading>{t('Take {0} off the committee?', name)}</Heading>
        <Body style={{ color: colors.ink }}>{t('They can no longer do committee work. They stay a resident.')}</Body>
        <Body style={{ color: colors.ink }}>{t('To join again, they need a yes from another member.')}</Body>
      </Screen>
    );
  }

  const stopped = privacy.stopped(id);
  const canTake = canTakeOff(person, setup, id);
  const canChange = canChangePhone(person, setup, id);
  const canMove = canMoveOut(person, setup, id);
  const request = joinAsks(setup, person).find((a) => a.who.id === id);
  const move = openMoves(extras, person).find((m) => m.person === id);
  const newNumber = listAsks(setup, person).find((a) => a.what === 'phone' && a.person === id);
  const mustStay = id !== person.id && !enoughWithout(setup, person, [id]);
  const mayAsk = role === 'resident' && !request && someoneCanAgree(setup, person, person.id);
  return (
    <Screen
      footer={
        (id !== person.id || canChange) && (
          <Footer>
            {canChange && <Button kind="other" label={t('Change phone number')} onPress={once(() => router.push({ pathname: '/resident-phone', params: { id } }))} />}
            {id !== person.id && <Button kind="other" label={t('Their phone is lost')} onPress={once(() => router.push({ pathname: '/lost-phone', params: { id } }))} />}
            {canTake && <Button kind="other" label={t('Take off the committee')} onPress={once(() => setLeaving(true))} />}
            {mayAsk && <Button kind="other" label={t('Put on the committee')} onPress={once(() => setJoining(true))} />}
            {canMove && <Button kind="other" label={t('They have moved out')} onPress={once(() => setAsking(true))} />}
          </Footer>
        )
      }>
      <BackButton onPress={goBack} />
      <Heading>{name}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{`${[flat, ...(listed.otherFlats ?? [])].join(', ')}\n${phone.slice(0, 5)} ${phone.slice(5)}\n${t(homeKinds.find((k) => k.kind === kind)!.label)}`}</Body>
      {stopped && <Body>{t('They stopped agreeing to the privacy page on {0}. Ask them whether to take them off the list.', day(stopped.slice(0, 10)))}</Body>}
      {move && <Body>{t('{0} said they are moving out. Last day: {1}.', name, day(move.lastDay))}</Body>}
      {credit > 0 && <Body>{t('{0} has {1} credit.', flat, formatRupees(credit))}</Body>}
      {newNumber && (
        <View>
          <ListRow label={t('New number: {0}', `${newNumber.phone!.slice(0, 5)}\u00a0${newNumber.phone!.slice(5)}`)} note={t('Waiting for another member’s yes')} onPress={() => router.push({ pathname: '/second-yes', params: { id: newNumber.id } })} />
        </View>
      )}
      {mustStay && <Body>{t('Two committee members from different flats must always stay. Put someone else on the committee before {0} leaves it.', name)}</Body>}
      {role === 'committee' && id !== person.id && <Body>{t('Only {0} can change their number while they are on the committee.', name)}</Body>}
      {request && <JoinWaiting name={name} by={request.by.id} />}
      {request && <Button kind="other" label={t(sending ? 'Please wait' : 'Take this request back')} onPress={once(() => void send(() => shared.takeBackJoin(id)))} />}
      {request && problem}
      {listed.otherFlats && id !== person.id && <Body>{t('They have more than one flat. Call the Nestly team if they move out.')}</Body>}
      {id === person.id && <Body>{t('If you move out, tap Language on the home page, then “I am moving out”. Another committee member confirms it.')}</Body>}
    </Screen>
  );
}
