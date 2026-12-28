import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { creditOf, creditToHold } from '@/data/credits';
import { canConfirm, leavers, openMoves } from '@/data/moving';
import { enoughWithout, getPeople } from '@/data/sample';
import { applyChecks } from '@/data/summary';
import type { MoveOut } from '@/data/types';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { useOnce } from '@/use-once';

/** One request to leave. Nestly closes for them only when someone of the committee, from another flat, says that they have left. */
export default function MoveOutScreen() {
  const { t, day } = useLanguage();
  const { person, online, setup, checks, committee, extras, shared } = useSession();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const [done, setDone] = useState<{ move: MoveOut; held: number } | null>(null);
  /** It stays on the screen until the answer is saved. */
  const [sending, setSending] = useState<{ move: MoveOut; names: string[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const show = useMessage();
  const once = useOnce();
  if (!person) return null;

  if (done) {
    return (
      <Screen
        footer={
          <Footer>
            {done.held > 0 && <Button label={t('See what to pay back')} onPress={once(() => router.replace('/pay-backs'))} />}
            <Button kind={done.held ? 'other' : 'main'} label={t('Done')} onPress={once(() => router.dismissTo('/work'))} />
          </Footer>
        }>
        <View style={{ height: 40 }} />
        <Heading style={done.move.whole ? undefined : { fontSize: 40, lineHeight: 52 }}>{done.move.whole ? t('Everyone has moved out of {0}', done.move.flat) : t('{0} has moved out', done.move.name)}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>
          {done.held ? t('{0} must be paid back to them. It is waiting under “Money to pay back”.', formatRupees(done.held)) : t('They can no longer open Nestly.')}
        </Body>
      </Screen>
    );
  }

  const move = sending?.move ?? openMoves(extras, person).find((m) => m.id === id);
  if (!move) return <Redirect href="/move-outs" />;
  const people = getPeople(person, setup);
  const leaving = leavers(people, move);
  const { flat, lastDay } = move;
  const due = canConfirm(person, move, todayIso());
  const enough = !!sending || enoughWithout(setup, person, leaving.map((p) => p.id));
  const ready = due && enough;
  const confirm = once(async () => {
    if (sending) return;
    setSending({ move, names: leaving.map((p) => p.name) });
    setFailed(false);
    const saved = await shared.closeMove(move.id);
    setSending(null);
    if (saved === 'away') return setFailed(true);
    if (saved !== 'taken') return setDone({ move, held: saved.held });
    show(t('This was taken back or confirmed by someone else.'));
    router.dismissTo('/work');
  });
  const owed = committee ? (applyChecks(committee, checks).owing.find((o) => o.flat === flat)?.amount ?? 0) : 0;
  const credit = creditOf(extras, flat);
  const held = creditToHold(extras, people.filter((p) => !leaving.some((l) => l.id === p.id)), flat);
  const elsewhere = leaving.filter((p) => p.otherFlats);
  return (
    <Screen
      footer={
        ready && (
          <Footer>
            <Problem>{failed ? t('Nestly can’t be reached. Check the internet and try again.') : ''}</Problem>
            <Button label={t(sending ? 'Please wait' : 'Yes, they have moved out')} onPress={confirm} />
            <Button kind="other" label={t('Not yet')} onPress={once(goBack)} />
          </Footer>
        )
      }>
      <BackButton onPress={goBack} />
      <Heading>{ready ? (move.whole ? t('Has everyone moved out of {0}?', flat) : t('Has {0} moved out of {1}?', move.name, flat)) : move.whole ? t('Everyone in {0} is moving out', flat) : t('{0} is moving out', move.name)}</Heading>
      <Body style={{ fontSize: 22, lineHeight: 31, color: colors.ink }}>{[...(move.whole ? [(sending?.names ?? leaving.map((p) => p.name)).join(', ')] : ready ? [] : [flat]), t('Last day: {0}', `${day(lastDay)} ${lastDay.slice(0, 4)}`)].join('\n')}</Body>
      <Body>{t('{0} said so on {1}.', move.name, day(move.askedAt.slice(0, 10)))}</Body>
      {ready && <Body style={{ color: colors.ink }}>{t('Nestly will close for them at once. You cannot undo this.')}</Body>}
      {ready && elsewhere.length > 0 && <Body style={{ color: colors.ink }}>{t('{0} has another flat, which stays open.', elsewhere.map((p) => p.name).join(', '))}</Body>}
      {person.flat === flat ? (
        <Body style={{ color: colors.ink }}>{t('Someone from another flat must confirm this.')}</Body>
      ) : (
        !due && <Body style={{ color: colors.ink }}>{t('You can confirm it from that day on. If they leave earlier, find them under “People”.')}</Body>
      )}
      {due && !enough && <Body style={{ color: colors.ink }}>{t('Two committee members from different flats must always stay. Put someone else on the committee before you confirm this.')}</Body>}
      {owed > 0 && <Body style={{ color: colors.ink }}>{t('{0} still owes {1}. That stays with the flat.', flat, formatRupees(owed))}</Body>}
      {online && !owed && <Body style={{ color: colors.ink }}>{t('If they paid too much, the society must pay it back to them. Nestly tells you once you confirm.')}</Body>}
      {credit > 0 && (
        <Body style={{ color: colors.ink }}>
          {held ? t('They paid {0} too much. The society must pay it back to them. The next resident does not get it.', formatRupees(held)) : t('{0} has {1} credit. It stays with the people still living there.', flat, formatRupees(credit))}
        </Body>
      )}
      <Body>{t('Ask for the society’s keys, cards and stickers.')}</Body>
    </Screen>
  );
}
