import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { useMessage } from '@/components/message';
import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import type { EmergencyContact } from '@/data/types';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { spaced } from '@/use-call';
import { useOnce } from '@/use-once';

/** The family member chosen for an emergency: someone else instead, or nobody. */
export default function EmergencyContactScreen() {
  const { t } = useLanguage();
  const { emergency, setContact } = useSession();
  const show = useMessage();
  const once = useOnce();
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState('');
  const [removing, setRemoving] = useState<EmergencyContact | null>(null); // The page stays until the answer is known.
  const contact = removing ?? emergency.contact;
  if (!contact) return <Redirect href="/emergency" />;

  if (asking) {
    const keep = () => {
      if (removing) return;
      setProblem('');
      setAsking(false);
    };
    const remove = once(async () => {
      if (removing) return;
      setRemoving(contact);
      setProblem('');
      if (!(await setContact(null))) {
        setRemoving(null);
        return setProblem(t('Nestly can’t be reached. Check the internet and try again.'));
      }
      show(t('{0} is no longer under Emergency.', contact.name));
      router.dismissTo('/home');
    });
    return (
      <Screen
        footer={
          <Footer>
            <Problem>{problem}</Problem>
            <Button label={t(removing ? 'Please wait' : 'Yes, take them off')} onPress={remove} />
            <Button kind="other" label={t('No, keep them')} onPress={keep} />
          </Footer>
        }>
        <BackButton onPress={keep} />
        <Heading>{t('Take {0} off?', contact.name)}</Heading>
        <Body style={{ fontSize: 22, lineHeight: 31 }}>{t('Emergency will then show only the guard and 112.')}</Body>
      </Screen>
    );
  }
  return (
    <Screen
      footer={
        <Footer>
          <Button label={t('Choose someone else')} onPress={() => router.push('/emergency-name')} />
          <Button kind="other" label={t('Take them off')} onPress={once(() => setAsking(true))} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{contact.name}</Heading>
      <Body style={{ fontFamily: fonts.strong, fontSize: 24, lineHeight: 34, color: colors.ink }}>{spaced(contact.phone)}</Body>
      <Body>{t('Only you can see this.')}</Body>
    </Screen>
  );
}
