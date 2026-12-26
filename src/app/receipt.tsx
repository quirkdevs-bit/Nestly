import { StyleSheet, View } from 'react-native';

import { Amounts } from '@/components/amounts';
import { BackButton, Body, Button, CallBar, Footer, Heading, Screen } from '@/components/ui';
import { goBack } from '@/go-back';
import { useLanguage } from '@/i18n/language';
import { formatRupees } from '@/i18n/translate';
import { useSession } from '@/session';
import { useCall } from '@/use-call';
import { colors, fonts } from '@/theme';
import { useWhatsApp } from '@/use-whatsapp';

export default function ReceiptScreen() {
  const { t, day, month } = useLanguage();
  const { home, receipt, societyName } = useSession();
  const whatsApp = useWhatsApp();
  const call = useCall();
  if (!receipt || !home) return null;
  const { secretaryName } = home;
  const send = () =>
    whatsApp(t('WhatsApp opens with the receipt ready to send.'), [
      `${societyName}, ${receipt.flat}`,
      `${t('{0} receipt', month(receipt.month))}: ${formatRupees(receipt.amount)}`,
      `${t('Paid by {0}', receipt.paidBy)}, ${t('on {0} by UPI', day(receipt.paidOn))}`,
      `${t('Receipt number')}: ${receipt.number}`,
      t('The society has received this money.'),
    ]);

  return (
    <Screen
      footer={
        <>
          <Footer>
            <Button label={t('Send it on WhatsApp')} onPress={send} />
          </Footer>
          <CallBar calls={[{ label: t('Need help? Call {0}', secretaryName), onPress: () => call('secretary') }]} />
        </>
      }>
      <BackButton onPress={goBack} />
      <Heading>{t('{0} receipt', month(receipt.month))}</Heading>
      <Heading role="none" style={{ fontSize: 68, lineHeight: 84 }}>{formatRupees(receipt.amount)}</Heading>
      {receipt.earlier > 0 && <Amounts parts={[{ label: month(receipt.month), amount: receipt.amount - receipt.earlier }, { label: t('Earlier dues'), amount: receipt.earlier }]} />}
      <Body style={styles.who}>
        {t('Paid by {0}', `${receipt.paidBy}, ${receipt.flat}`)}
        {'\n'}
        {t('on {0} by UPI', day(receipt.paidOn))}
      </Body>
      <View style={styles.number}>
        <Body style={{ fontSize: 18, lineHeight: 26 }}>{t('Receipt number')}</Body>
        <Body style={styles.digits}>{receipt.number}</Body>
      </View>
      <Body>{t('The society has received this money.')}</Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  who: { fontSize: 22, lineHeight: 31, color: colors.ink },
  number: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 14 },
  digits: { fontFamily: fonts.strong, fontSize: 27, lineHeight: 37, color: colors.ink },
});
