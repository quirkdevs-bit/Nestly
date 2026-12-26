import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { useMessage } from '@/components/message';
import { BackButton, Body, Heading, Screen } from '@/components/ui';
import { whoToRemind } from '@/data/sample';
import { applyChecks } from '@/data/summary';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees } from '@/i18n/translate';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useWhatsApp } from '@/use-whatsapp';

export default function DuesScreen() {
  const { t } = useLanguage();
  const { person, setup, societyName, payment, checks, reminded, addReminder, committee: saved } = useSession();
  const show = useMessage();
  const whatsApp = useWhatsApp();
  if (!person || !saved) return null;

  const { owing, paymentsToCheck } = applyChecks(saved, checks);
  const waiting = new Set(paymentsToCheck.map((p) => p.flat));
  if (payment === 'paid' || payment === 'unsure') waiting.add(person.flat);

  /** Why this flat has no Remind button, if it has none. */
  const noteFor = (flat: string) => {
    if (waiting.has(flat)) return t('To be checked');
    if (flat === person.flat) return t('My home');
    return reminded.includes(flat) ? t('Reminder opened') : null;
  };
  const remind = async (flat: string, amount: number) => {
    const saved = await addReminder(flat);
    const who = whoToRemind(setup.people, flat);
    if (saved === 'saved')
      whatsApp(
        t('WhatsApp opens with a kind reminder for {0}.', flat),
        [
          who ? t('Hello {0},', who.name) : t('Hello,'),
          t('A kind reminder from the committee of {0}: {1} is due for {2}.', societyName, formatRupees(amount), flat),
          t('You can see it in Nestly. If you have already paid, please tell us there.'),
        ],
        who?.phone,
      );
    if (saved === 'away') show(t('Nestly can’t be reached. Check the internet and try again.'));
  };

  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Not fully paid')}</Heading>
      <Body>{t('{0} flats. Only the committee sees this.', owing.length)}</Body>
      <View>
        {owing.map(({ flat, amount }) => {
          const note = noteFor(flat);
          return (
            <View key={flat} style={styles.row}>
              <View style={styles.who}>
                <Text style={styles.flat}>{flat}</Text>
                <Text style={styles.small}>{t('{0} due', formatRupees(amount))}</Text>
              </View>
              {note ? (
                <Text style={[styles.small, styles.note]}>{note}</Text>
              ) : (
                <Pressable
                  role="button"
                  aria-label={t('Remind {0} on WhatsApp', flat)}
                  onPress={() => remind(flat, amount)}
                  style={({ pressed }) => [styles.remind, pressed && { opacity: 0.7 }]}>
                  <Text style={styles.remindText}>{t('Remind')}</Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 76, borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  who: { flex: 1 },
  flat: { fontFamily: fonts.strong, fontSize: 21, lineHeight: 29, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 18, lineHeight: 26, color: colors.muted },
  note: { maxWidth: '50%', textAlign: 'right' },
  remind: { minHeight: 52, maxWidth: '60%', borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 8, justifyContent: 'center' },
  remindText: { fontFamily: fonts.medium, fontSize: 19, lineHeight: 26, color: colors.ink, textAlign: 'center' },
});
