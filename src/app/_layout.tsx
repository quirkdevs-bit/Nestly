import { Hind_400Regular } from '@expo-google-fonts/hind/400Regular';
import { Hind_500Medium } from '@expo-google-fonts/hind/500Medium';
import { Hind_600SemiBold } from '@expo-google-fonts/hind/600SemiBold';
import { HindSiliguri_400Regular } from '@expo-google-fonts/hind-siliguri/400Regular';
import { HindSiliguri_500Medium } from '@expo-google-fonts/hind-siliguri/500Medium';
import { HindSiliguri_600SemiBold } from '@expo-google-fonts/hind-siliguri/600SemiBold';
import { TiroBangla_400Regular } from '@expo-google-fonts/tiro-bangla/400Regular';
import { TiroDevanagariHindi_400Regular } from '@expo-google-fonts/tiro-devanagari-hindi/400Regular';
import { useFonts } from 'expo-font';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MessageProvider } from '@/components/message';
import { NoAnswer } from '@/components/no-answer';
import { LanguageProvider, useLanguage } from '@/i18n/language';
import { OnlineSessionProvider } from '@/online-session';
import { online } from '@/server';
import { landingFor, SessionProvider, useSession } from '@/session';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync();

const Session = online ? OnlineSessionProvider : SessionProvider;

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LanguageProvider>
        <Session>
          <MessageProvider>
            <StatusBar style="dark" />
            <Screens />
          </MessageProvider>
        </Session>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}

function Screens() {
  const { ready: languageReady } = useLanguage();
  const { ready: sessionReady, access, tryAgain, alerts, home } = useSession();
  const [fontsLoaded, fontError] = useFonts({
    TiroBangla_400Regular,
    HindSiliguri_400Regular,
    HindSiliguri_500Medium,
    HindSiliguri_600SemiBold,
    TiroDevanagariHindi_400Regular,
    Hind_400Regular,
    Hind_500Medium,
    Hind_600SemiBold,
  });
  // If a font fails, open with the phone's own font rather than not at all.
  const ready = languageReady && sessionReady && (fontsLoaded || !!fontError);

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  // A tapped alert opens what it is about. A bill is what the home screen asks about, and it shows who of the daily help came today.
  const { opened, tapped } = alerts;
  const tappedNow = ready && access.resident && (tapped !== 'visitor' || home?.visitor) ? tapped : null;
  useEffect(() => {
    if (!tappedNow) return;
    opened();
    router.dismissTo('/home');
    if (tappedNow === 'visitor' || tappedNow === 'notice') router.push(tappedNow === 'visitor' ? '/visitor' : '/notices');
  }, [tappedNow, opened]);

  if (!ready) return null;
  if (tryAgain) return <NoAnswer onTryAgain={tryAgain} emergency />;
  const landing = landingFor(access);
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Protected guard={access.signedOut} redirectTo={landing}>
        <Stack.Screen name="index" />
        <Stack.Screen name="phone" />
        <Stack.Screen name="code" />
      </Stack.Protected>
      <Stack.Protected guard={access.startShift} redirectTo={landing}>
        <Stack.Screen name="duty" />
        <Stack.Screen name="pin" />
      </Stack.Protected>
      <Stack.Protected guard={access.startShift || access.consent} redirectTo={landing}>
        <Stack.Screen name="language" />
      </Stack.Protected>
      <Stack.Protected guard={access.consent} redirectTo={landing}>
        <Stack.Screen name="consent" />
      </Stack.Protected>
      <Stack.Protected guard={access.setup} redirectTo={landing}>
        <Stack.Screen name="setup" />
        <Stack.Screen name="setup-flats" />
        <Stack.Screen name="people" />
      </Stack.Protected>
      <Stack.Protected guard={access.setup || access.sharedWork} redirectTo={landing}>
        <Stack.Screen name="person-name" />
        <Stack.Screen name="person-role" />
        <Stack.Screen name="person-flat" />
        <Stack.Screen name="person-home" />
        <Stack.Screen name="person-phone" />
        <Stack.Screen name="person-pin" />
      </Stack.Protected>
      <Stack.Protected guard={access.setup || access.starting} redirectTo={landing}>
        <Stack.Screen name="upi" />
      </Stack.Protected>
      <Stack.Protected guard={access.resident} redirectTo={landing}>
        <Stack.Screen name="home" />
        <Stack.Screen name="pay" />
        <Stack.Screen name="receipt" />
        <Stack.Screen name="visitor" />
        <Stack.Screen name="emergency" />
        <Stack.Screen name="emergency-contact" />
        <Stack.Screen name="emergency-name" />
        <Stack.Screen name="emergency-phone" />
        <Stack.Screen name="parcels" />
        <Stack.Screen name="who-came" />
        <Stack.Screen name="alerts" />
        <Stack.Screen name="guests" />
        <Stack.Screen name="guest-name" />
        <Stack.Screen name="coming" />
        <Stack.Screen name="coming-company" />
        <Stack.Screen name="coming-what" />
        <Stack.Screen name="coming-cab" />
        <Stack.Screen name="coming-done" />
        <Stack.Screen name="guest-pass" />
        <Stack.Screen name="helpers" />
        <Stack.Screen name="helper-kind" />
        <Stack.Screen name="helper-name" />
        <Stack.Screen name="helper-phone" />
        <Stack.Screen name="helper" />
      </Stack.Protected>
      <Stack.Protected guard={access.shared} redirectTo={landing}>
        <Stack.Screen name="notices" />
        <Stack.Screen name="problems" />
        <Stack.Screen name="problem-kind" />
        <Stack.Screen name="problem-where" />
        <Stack.Screen name="problem-tell" />
        <Stack.Screen name="problem" />
        <Stack.Screen name="safety" />
        <Stack.Screen name="safety-fire" />
        <Stack.Screen name="fire" />
        <Stack.Screen name="water" />
        <Stack.Screen name="moving" />
        <Stack.Screen name="moving-who" />
        <Stack.Screen name="moving-day" />
        <Stack.Screen name="moving-pay" />
        <Stack.Screen name="hall" />
        <Stack.Screen name="hall-day" />
        <Stack.Screen name="hall-time" />
        <Stack.Screen name="hall-why" />
        <Stack.Screen name="hall-ask" />
        <Stack.Screen name="hall-request" />
      </Stack.Protected>
      <Stack.Protected guard={access.sharedWork} redirectTo={landing}>
        <Stack.Screen name="work" />
        <Stack.Screen name="problems-all" />
        <Stack.Screen name="notice-write" />
        <Stack.Screen name="safety-item" />
        <Stack.Screen name="fire-part" />
        <Stack.Screen name="water-times" />
        <Stack.Screen name="move-outs" />
        <Stack.Screen name="move-out" />
        <Stack.Screen name="water-time" />
        <Stack.Screen name="safety-kind" />
        <Stack.Screen name="safety-place" />
        <Stack.Screen name="safety-date" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="settings-hall" />
        <Stack.Screen name="settings-tenants" />
        <Stack.Screen name="expense-amount" />
        <Stack.Screen name="expense-kind" />
        <Stack.Screen name="expense-name" />
        <Stack.Screen name="expense-day" />
        <Stack.Screen name="expense-bill" />
        <Stack.Screen name="statement-opening" />
        <Stack.Screen name="statement-other" />
        <Stack.Screen name="statement-check" />
        <Stack.Screen name="residents" />
        <Stack.Screen name="resident" />
        <Stack.Screen name="resident-phone" />
        <Stack.Screen name="second-yes" />
        <Stack.Screen name="gate-phone" />
        <Stack.Screen name="join" />
        <Stack.Screen name="guards" />
        <Stack.Screen name="guard" />
        <Stack.Screen name="visitor-days" />
        <Stack.Screen name="pay-backs" />
        <Stack.Screen name="pay-back" />
      </Stack.Protected>
      <Stack.Protected guard={access.accounts} redirectTo={landing}>
        <Stack.Screen name="accounts" />
        <Stack.Screen name="expenses" />
        <Stack.Screen name="expense" />
        <Stack.Screen name="expense-report" />
        <Stack.Screen name="statements" />
        <Stack.Screen name="statement" />
      </Stack.Protected>
      <Stack.Protected guard={access.committee} redirectTo={landing}>
        <Stack.Screen name="committee" options={{ animation: 'none' }} />
      </Stack.Protected>
      <Stack.Protected guard={access.starting} redirectTo={landing}>
        <Stack.Screen name="upi-check" />
        <Stack.Screen name="old-dues" />
      </Stack.Protected>
      <Stack.Protected guard={access.bills} redirectTo={landing}>
        <Stack.Screen name="bills" />
      </Stack.Protected>
      <Stack.Protected guard={access.payments} redirectTo={landing}>
        <Stack.Screen name="check" />
        <Stack.Screen name="dues" />
        <Stack.Screen name="checked" />
      </Stack.Protected>
      <Stack.Protected guard={access.guard} redirectTo={landing}>
        <Stack.Screen name="gate" />
        <Stack.Screen name="visit-flat" />
        <Stack.Screen name="visit-why" />
        <Stack.Screen name="visit-company" />
        <Stack.Screen name="visit-cab" />
        <Stack.Screen name="visit-name" />
        <Stack.Screen name="visit-phone" />
        <Stack.Screen name="visit-answer" />
        <Stack.Screen name="visit-change" />
        <Stack.Screen name="guest-code" />
        <Stack.Screen name="gate-helpers" />
      </Stack.Protected>
      <Stack.Protected guard={access.resident || access.guard || access.setup} redirectTo={landing}>
        <Stack.Screen name="me" />
        <Stack.Screen name="lost-phone" />
        <Stack.Screen name="privacy" />
      </Stack.Protected>
    </Stack>
  );
}
