import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';

import { load, save } from '@/storage';
import { formatClock, formatDay, formatMonth, formatWhen, isLanguage, translate, type Language, type Phrase } from './translate';

const KEY = 'nestly.language';

type LanguageValue = {
  language: Language;
  ready: boolean;
  setLanguage: (language: Language) => void;
  t: (phrase: Phrase, ...values: (string | number)[]) => string;
  day: (isoDate: string) => string;
  month: (isoMonth: string) => string;
  when: (isoTime: string) => string;
  clock: (isoTime: string) => string;
};

const LanguageContext = createContext<LanguageValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setCurrent] = useState<Language>('en');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    load(KEY).then((saved) => {
      if (isLanguage(saved)) setCurrent(saved);
      setReady(true);
    });
  }, []);

  const value = useMemo<LanguageValue>(
    () => ({
      language,
      ready,
      setLanguage: (next) => {
        setCurrent(next);
        save(KEY, next);
      },
      t: (phrase, ...values) => translate(language, phrase, ...values),
      day: (isoDate) => formatDay(language, isoDate),
      month: (isoMonth) => formatMonth(language, isoMonth),
      when: (isoTime) => formatWhen(language, isoTime),
      clock: (isoTime) => formatClock(language, isoTime),
    }),
    [language, ready],
  );
  return <LanguageContext value={value}>{children}</LanguageContext>;
}

export function useLanguage() {
  const value = use(LanguageContext);
  if (!value) throw new Error('useLanguage needs LanguageProvider');
  return value;
}
