import { localIso, type Phrase } from '@/i18n/translate';

import type { Consent } from './types';

/** Raise this whenever what the page says changes in meaning. Everyone is then asked again. The text of each version is kept in docs/04-privacy.md. */
export const PRIVACY_VERSION = 3;

type Part = { title: Phrase; lines: Phrase[] };

const choices: Phrase[] = [
  'You can see what is kept about you, have it corrected, or ask for it to be erased. Call your committee.',
  'You can stop agreeing at any time. Tap Language, then Privacy.',
  'If the answer does not satisfy you, you can complain to the Data Protection Board of India.',
];

/** Everything the page says. It must be true of the app as it is: change it together with what the app keeps. */
export const privacyPage: Record<'resident' | 'guard', Part[]> = {
  resident: [
    {
      title: 'What we keep, and why',
      lines: [
        'Your name, phone number and flat, so that you can sign in and your society can reach you.',
        'Your bills and payments, for the society’s accounts.',
        'Your visitors, guests and daily help, with their names and phone numbers, so that you decide who comes in.',
        'Which company a delivery is from, and the last 4 digits of a cab’s number, so that you know what has come.',
        'What you report as broken, with its photo, and your hall bookings, so that the committee can answer.',
        'If you choose to add them: a family member to call in an emergency, and alerts on this phone.',
        'If you tell us that you are moving out: your last day and, if you add it, your UPI ID, so that the society can pay back what it owes you. Your home and the committee see them. They are erased after 1 year.',
      ],
    },
    {
      title: 'Who can see it',
      lines: [
        'The committee sees your name, phone number, flat, payments, reports and bookings. It does not see your visitors or daily help, only how many visitors came each day.',
        'The guard sees who comes to your flat. If nobody answers about a visitor, the guard also sees a phone number to call.',
        'People in your flat see its bills, visitors and daily help.',
        'Other residents see nothing about you. But if you are on the committee, they see your name and can call you.',
        'Two companies do work for us: Supabase stores everything in Mumbai, and Google delivers the alerts.',
        'Nobody uses it for advertising, and it is never sold.',
      ],
    },
    {
      title: 'How long we keep it',
      lines: [
        'You see your visitors for 90 days. They are erased after 1 year.',
        'When you move out, Nestly closes for you. Your phone number is erased after 1 year.',
        'Bills, payments and receipts stay, because they are the society’s accounts.',
      ],
    },
    { title: 'Your choice', lines: choices },
  ],
  guard: [
    {
      title: 'What we keep, and why',
      lines: ['Your name, and when your shifts start and end, so that the society knows who was at the gate.', 'The visitors, guests and daily help you record.', 'Your secret number, in a form that nobody can read.'],
    },
    {
      title: 'Who can see it',
      lines: ['The committee sees your name and your shifts.', 'Residents see your name when someone is at the gate for them.', 'A company stores it for us in Mumbai: Supabase.', 'Nobody uses it for advertising, and it is never sold.'],
    },
    { title: 'How long we keep it', lines: ['When you stop working here, your name and shifts are erased after 1 year.'] },
    { title: 'Your choice', lines: choices },
  ],
};

const newest = (consents: Consent[], who: string) => consents.filter((c) => c.who === who).sort((a, b) => b.at.localeCompare(a.at) || b.version - a.version)[0];

/** Their yes to the page as it is now. */
export const agreement = (consents: Consent[], who: string) => consents.find((c) => c.who === who && c.version === PRIVACY_VERSION && !c.stoppedAt) ?? null;

/** Agreed to an older page, which has changed since. */
export const pageChanged = (consents: Consent[], who: string) => !agreement(consents, who) && consents.some((c) => c.who === who && !c.stoppedAt);

/** When they stopped agreeing. Null for everyone who agrees, or was never asked. */
export const stoppedAgreeing = (consents: Consent[], who: string) => (consents.some((c) => c.who === who && !c.stoppedAt) ? null : (newest(consents, who)?.stoppedAt ?? null));

// The made-up societies keep theirs on this phone.
export const newConsent = (who: string, at = localIso(Date.now())): Consent => ({ who, version: PRIVACY_VERSION, at, stoppedAt: null });
export const stopConsents = (consents: Consent[], who: string, at = localIso(Date.now())) => consents.map((c) => (c.who === who && !c.stoppedAt ? { ...c, stoppedAt: at } : c));

export function readConsents(saved: string | null): Consent[] {
  try {
    const all = JSON.parse(saved ?? '[]');
    return Array.isArray(all) ? all.filter((c) => c?.who && c.version && c.at) : [];
  } catch {
    return []; // Damaged: they are asked again.
  }
}
