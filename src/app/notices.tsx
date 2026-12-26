import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { BackButton, Body, Button, Heading, Problem, Screen } from '@/components/ui';
import { getNotices, unreadNotices } from '@/data/notices';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useOnce } from '@/use-once';

/** Every notice in full. The committee can also write one or take one down. */
export default function NoticesScreen() {
  const { t, when } = useLanguage();
  const { person, access, extras, shared } = useSession();
  const [sure, setSure] = useState<string | null>(null); // The notice about to be taken down.
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const once = useOnce();

  const unread = !!person && unreadNotices(extras, person).length > 0;
  useEffect(() => {
    if (unread) shared.readNotices();
  }, [unread, shared]);
  if (!person) return null;

  const notices = getNotices(extras);
  const takeDown = (id: string) =>
    once(async () => {
      if (busy) return;
      setBusy(true);
      const done = await shared.takeDownNotice(id);
      setBusy(false);
      setFailed(!done);
      if (done) setSure(null);
    });
  return (
    <Screen>
      <BackButton onPress={goBack} />
      <Heading>{t('Notices')}</Heading>
      {access.sharedWork && <Button label={t('Write a notice')} onPress={() => router.push('/notice-write')} />}
      {notices.map(({ id, words, by, at }) => (
        <View key={id} style={styles.notice}>
          <Text style={styles.words}>{words}</Text>
          <Text style={styles.from}>{`${t('{0}, for the committee', by)}\n${when(at)}`}</Text>
          {access.sharedWork &&
            (sure === id ? (
              <View style={styles.sure}>
                <Body style={{ color: colors.ink }}>{t('Take it down? Nobody will see it any more.')}</Body>
                <Problem>{failed ? t('Nestly can’t be reached. Check the internet and try again.') : ''}</Problem>
                <Button label={t(busy ? 'Please wait' : 'Yes, take it down')} onPress={takeDown(id)} />
                <Button kind="other" label={t('No, keep it')} onPress={() => setSure(null)} />
              </View>
            ) : (
              <Button kind="other" label={t('Take it down')} onPress={once(() => {
                  setSure(id);
                  setFailed(false);
                })} />
            ))}
        </View>
      ))}
      {!notices.length && <Body>{t('There are no notices.')}</Body>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  notice: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 16, paddingBottom: 6, gap: 8 },
  words: { fontFamily: fonts.medium, fontSize: 22, lineHeight: 32, color: colors.ink },
  from: { fontFamily: fonts.body, fontSize: 18, lineHeight: 26, color: colors.muted },
  sure: { gap: 14 },
});
