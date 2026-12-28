import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { AreaSwitch } from '@/components/area-switch';
import { SafetyAlert } from '@/components/safety-alert';
import { BlocksScene } from '@/components/scenes';
import { Body, Heading, LanguageButton, ListRow, NowCard, Screen } from '@/components/ui';
import { Starting } from '@/components/starting';
import { nextBills } from '@/data/bills';
import { requestsToAnswer } from '@/data/hall';
import { unansweredProblems } from '@/data/problems';
import { movesToConfirm } from '@/data/moving';
import { listAsksToAnswer } from '@/data/list-asks';
import { joinAsksToAnswer } from '@/data/sample';
import { applyChecks, summarise } from '@/data/summary';
import { useLanguage } from '@/i18n/language';
import { formatRupees, todayIso } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';

export default function CommitteeScreen() {
  const { t, month } = useLanguage();
  const { person, payment, checks, access, setup, extras, billing, committee: saved } = useSession();
  if (access.starting) return <Starting />;
  if (!person || !saved) return null;

  const data = applyChecks(saved, checks);
  const { flats, paid, collected, billed, owed, blocks } = summarise(data);
  const ownWaiting = payment === 'paid' || payment === 'unsure';
  const requests = requestsToAnswer(extras, person, todayIso()).length;
  const broken = unansweredProblems(extras, person).length;
  const joining = joinAsksToAnswer(setup, person).length;
  const listing = listAsksToAnswer(setup, person).length;
  const leaving = movesToConfirm(extras, person, todayIso()).length;
  const next = billing && nextBills(billing.last, todayIso());
  const count = data.paymentsToCheck.length;

  return (
    <Screen
      scene={
        <>
          <AreaSwitch current="committee" />
          <View>
            <BlocksScene label={t('The blocks. A lit window is a flat that has paid.')} data={data} />
            <LanguageButton onPress={() => router.push('/me')} />
            <View style={styles.labels}>
              {blocks.map((b) => (
                <Text key={b.name} style={styles.label}>
                  {t('{0}: {1} of {2}', b.name, b.paid, b.flats)}
                </Text>
              ))}
            </View>
          </View>
        </>
      }>
      <Heading style={{ fontSize: 30, lineHeight: 40 }}>{t('{0} of {1} flats have paid', paid, flats)}</Heading>
      <Body>
        {t(data.earlier > 0 ? '{0} of {1}, with earlier dues.' : '{0} of {1} for this month.', formatRupees(collected), formatRupees(billed))}
        {'\n'}
        {t('Lit windows have paid.')}
      </Body>
      {count > 0 ? (
        <NowCard title={count === 1 ? t('1 payment to check') : t('{0} payments to check', count)} detail={t('Look for each one in the bank account')} action={t('Check now')} onPress={() => router.push('/check')} />
      ) : access.bills && ownWaiting ? (
        <NowCard title={t('Another committee member is needed')} detail={t('Someone from another flat must check your own payment.')} />
      ) : next?.ready ? (
        <NowCard title={t('It is time for the {0} bills', month(next.month))} detail={t('Look at the amount, then send them all at once.')} action={t('Monthly bills')} onPress={() => router.push('/bills')} />
      ) : billing?.last && person.society === 'new' && !setup.payments.length ? (
        <NowCard title={t('{0} bills are sent', month(billing.last))} detail={t('Payments to check will appear here.')} />
      ) : (
        <NowCard title={t('Every payment is checked')} detail={t('New ones will appear here.')} />
      )}
      <SafetyAlert />
      <View>
        {listing > 0 && <ListRow label={t('New people and numbers')} note={t('{0} to answer', listing)} onPress={() => router.push('/second-yes')} />}
        {joining > 0 && <ListRow label={t('New committee members')} note={t('{0} to answer', joining)} onPress={() => router.push('/join')} />}
        {leaving > 0 && <ListRow label={t('Moving out')} note={t('{0} to confirm', leaving)} onPress={() => router.push('/move-outs')} />}
        <ListRow label={t('Not fully paid')} note={t('{0} flats, {1}', flats - paid, formatRupees(owed))} onPress={() => router.push('/dues')} />
        {access.sharedWork && <ListRow label={t('Broken things')} note={broken ? t('{0} to answer', broken) : undefined} onPress={() => router.push('/problems-all')} />}
        {extras.hall.on && <ListRow label={t('Community hall')} note={requests ? t('{0} to answer', requests) : undefined} onPress={() => router.push('/hall')} />}
        {access.sharedWork && <ListRow label={t('Committee work')} onPress={() => router.push('/work')} />}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Lines up with the three blocks in the drawing.
  labels: { flexDirection: 'row', backgroundColor: '#E4DDCE', justifyContent: 'center', paddingBottom: 8 },
  label: { width: '31.3%', textAlign: 'center', fontFamily: fonts.strong, fontSize: 16, lineHeight: 23, color: colors.ink },
});
