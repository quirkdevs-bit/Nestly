import { useState } from 'react';

import { BackButton, Body, Button, Footer, Heading, Problem, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/session';
import { colors, fonts } from '@/theme';
import { useOnce } from '@/use-once';

/** Whether tenants see where the society's money goes. */
export default function SettingsTenantsScreen() {
  const { t } = useLanguage();
  const { person, extras, shared } = useSession();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const once = useOnce(); // On and off are the same button.
  if (!person) return null;
  const on = extras.tenantsSeeAccounts;
  const turn = once(async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const saved = await shared.setTenantsSeeAccounts(!on);
    setBusy(false);
    setFailed(!saved);
  });
  return (
    <Screen
      footer={
        <Footer>
          <Problem>{failed ? t('Nestly can’t be reached. Check the internet and try again.') : ''}</Problem>
          <Button kind={on ? 'other' : 'main'} label={t(busy ? 'Please wait' : on ? 'Turn it off' : 'Turn it on')} onPress={turn} />
        </Footer>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('Accounts for tenants')}</Heading>
      <Body style={{ fontFamily: fonts.strong, fontSize: 24, lineHeight: 33, color: colors.ink }}>{on ? t('On') : t('Off')}</Body>
      <Body style={{ color: colors.ink }}>{on ? t('Owners and tenants can see “Society accounts”.') : t('Only owners and the committee can see “Society accounts”.')}</Body>
      <Body>{t('This shows where the society’s money goes. Family see what the people they live with see.')}</Body>
    </Screen>
  );
}
