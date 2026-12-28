import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { forgetPhone, savePhone } from '@/data/online-gate';
import type { AlertKind, Alerts } from '@/data/types';
import { useLanguage } from '@/i18n/language';
import { canAlert, clearAlerts, clearKind, giveUpAddress, nameAlerts, permission, phoneAddress, watchAlerts } from '@/phone-alerts';
import { load, save } from '@/storage';

const LATER = 'nestly.alerts-later';
/** After a tap, how long to wait for what it is about to be read from the server. */
const TAP_MS = 15_000;

/** Alerts on this phone, for someone who has a flat. `refresh` reads everything again. */
export function useAlerts(wanted: boolean, refresh: () => void): Alerts & { stop: () => void } {
  const { t, language } = useLanguage();
  const [state, setState] = useState<Alerts['state']>(null);
  const [later, setLater] = useState(true);
  const [tapped, setTapped] = useState<AlertKind | null>(null);
  const address = useRef<string | null>(null);
  const use = canAlert && wanted;
  const visitors = t('Visitors at the gate');
  const news = t('Bills and notices');
  const help = t('Daily help');

  const connect = useCallback(async (ask: boolean): Promise<'on' | 'off' | 'blocked' | 'away'> => {
    try {
      await nameAlerts(visitors, news, help);
      const allowed = await permission(ask);
      if (allowed !== 'on') return allowed;
      const found = await phoneAddress();
      if (!(await savePhone(found, language))) return 'away';
      address.current = found;
      return 'on';
    } catch {
      return 'away'; // Google can't be reached, or this phone has no Google services.
    }
  }, [visitors, news, help, language]);

  useEffect(() => {
    if (!use) return;
    let current = true;
    // Also when they come back from the phone's settings.
    const check = async () => {
      clearKind('news'); // The home screen shows them now.
      const kept = await load(LATER);
      const result = await connect(false);
      if (!current) return;
      setLater(!!kept);
      setState((now) => (result === 'away' ? (now ?? 'off') : result));
    };
    check();
    const opened = AppState.addEventListener('change', (app) => app === 'active' && check());
    return () => {
      current = false;
      opened.remove();
    };
  }, [use, connect]);

  useEffect(() => {
    if (!use) return;
    return watchAlerts(refresh, (kind) => {
      setTapped(kind);
      refresh();
    });
  }, [use, refresh]);

  useEffect(() => {
    if (!tapped) return;
    const timer = setTimeout(() => setTapped(null), TAP_MS);
    return () => clearTimeout(timer);
  }, [tapped]);

  return useMemo(
    () => ({
      state: use ? state : null,
      offer: use && state === 'off' && !later,
      turnOn: async () => {
        const result = await connect(true);
        if (result !== 'away') setState(result);
        return result;
      },
      notNow: () => {
        setLater(true);
        save(LATER, 'yes');
      },
      tapped: use ? tapped : null,
      opened: () => setTapped(null),
      stop: () => {
        if (!canAlert) return;
        if (address.current) forgetPhone(address.current);
        address.current = null;
        giveUpAddress();
        clearAlerts(); // They name this home's visitors.
        setState(null);
        setTapped(null);
        save(LATER, null);
      },
    }),
    [use, state, later, tapped, connect],
  );
}
