import { act, fireEvent, screen } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
import { Linking } from 'react-native';
import { renderRouter } from 'expo-router/testing-library';

import * as sample from '@/data/sample';
import { newSetup } from '@/data/setup';
import { languages, translate, type Language, type Phrase } from '@/i18n/translate';
import { sharePage } from '@/share-page';

jest.mock('@/share-page', () => ({ sharePage: jest.fn(async () => true) }));
jest.mock('expo-secure-store', () => {
  const kept = new Map<string, string>();
  return {
    kept,
    getItemAsync: async (k: string) => kept.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void kept.set(k, v),
    deleteItemAsync: async (k: string) => void kept.delete(k),
  };
});
jest.mock('expo-image-picker', () => ({ requestCameraPermissionsAsync: jest.fn(), launchCameraAsync: jest.fn(), launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: { manipulate: (uri: string) => ({ renderAsync: async () => ({ saveAsync: async () => ({ uri: uri.replace('.jpg', '-plain.jpg') }) }) }) },
}));
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: () => [true, null] }));

const { kept } = SecureStore as unknown as { kept: Map<string, string> };
const button = (name: string) => screen.getByRole('button', { name });
const agreeing = { byItself: true };
/** Everyone agrees to the privacy page as it comes, except where a test looks at the page itself. */
const tap = async (name: string) => {
  await fireEvent.press(button(name));
  if (!agreeing.byItself) return;
  const yes = languages.map((l) => screen.queryByRole('button', { name: translate(l.id, 'I agree') })).find(Boolean);
  if (yes) await fireEvent.press(yes);
};
const type = async (digits: string) => {
  for (const d of digits) await tap(d);
};
const open = async () => {
  await renderRouter('./src/app');
  await act(async () => {});
};
const visit = (path: string) => act(async () => router.push(path as never));

async function signIn(phone: string, language: Language = 'en') {
  await open();
  return enter(phone, language);
}

async function enter(phone: string, language: Language = 'en') {
  const t = (p: Phrase, ...v: string[]) => translate(language, p, ...v);
  await tap({ en: 'English', as: 'অসমীয়া', bn: 'বাংলা', hi: 'हिन्दी' }[language]);
  await type(phone);
  await tap(t('Send me a code'));
  await type('123456');
  await tap(t('Sign in'));
  expect(router.canGoBack()).toBe(false); // Back must not return to the sign-in screens.
  return t;
}

beforeEach(() => {
  kept.clear();
  agreeing.byItself = true;
  jest.useFakeTimers({ now: new Date(2026, 11, 23, 9), doNotFake: ['setImmediate', 'queueMicrotask', 'nextTick'] });
});
afterEach(() => jest.useRealTimers());

test('wrong numbers and codes are refused', async () => {
  await open();
  await tap('English');
  await type('98');
  await tap('Send me a code');
  expect(screen.getByText('The phone number needs 10 digits.')).toBeTruthy();
  await type('11111111');
  await tap('Send me a code');
  expect(screen.getByText(/not on the society’s list/)).toBeTruthy();
  await tap('Clear');
  await type('9800000001');
  await tap('Send me a code');
  await type('000000');
  await tap('Sign in');
  expect(screen.getByText('This code is not right.')).toBeTruthy();
  expect(screen).toHavePathname('/code');
});

test('resident: gate first, then money, and no way into other areas', async () => {
  await signIn('9800000001');
  expect(screen).toHavePathname('/home');
  expect(screen.getByText('Good morning, Sarah')).toBeTruthy();
  expect(screen.queryByText('Committee')).toBeNull();
  await tap('See who it is');
  await tap('Let Arun in');
  expect(screen.getByText('Arun can come in')).toBeTruthy();
  await tap('Done');
  expect(screen.getByText('₹5,000 by 31 December')).toBeTruthy();
  for (const path of ['/committee', '/check', '/checked', '/dues', '/gate', '/visit-flat', '/visit-answer', '/guest-code', '/duty', '/phone', '/setup', '/people', '/upi', '/upi-check', '/old-dues']) {
    await visit(path);
    expect(screen).toHavePathname('/home');
  }
});

test('paying: never asked to pay twice, and nothing marks a payment as received', async () => {
  await signIn('9800000002');
  await tap('Pay ₹5,000');
  expect(screen).toHavePathname('/pay');
  expect(screen.getByText('December maintenance')).toBeTruthy();
  await tap('Pay ₹5,000');
  // Back out without answering: home asks what happened, not for money.
  await act(async () => router.back());
  expect(screen).toHavePathname('/home');
  expect(screen.queryByRole('button', { name: 'Pay ₹5,000' })).toBeNull();
  expect(screen.queryByText('Being checked')).toBeNull();
  await tap('Tell us');
  await tap('No, it did not');
  await tap('Pay ₹5,000');
  await tap('I am not sure');
  expect(screen.getByText('That is all right')).toBeTruthy();
  await tap('Done');
  expect(screen).toHavePathname('/home');
  expect(screen.getByText('Being checked')).toBeTruthy();
  await fireEvent.press(screen.getByText('Being checked'));
  expect(screen.getByText('December is being checked')).toBeTruthy();
  await tap('See my last receipt');
  expect(screen.getByText('November receipt')).toBeTruthy();
  expect(screen.getByText('GV-2026-1201')).toBeTruthy();
  await tap('Go back');
  expect(screen).toHavePathname('/pay');
});

test('already paid another way: asked once more, then never asked to pay', async () => {
  await signIn('9800000002');
  await tap('I have already paid');
  expect(screen.getByText('Have you already paid ₹5,000?')).toBeTruthy();
  await tap('No, not yet');
  expect(screen).toHavePathname('/home');
  await tap('Pay ₹5,000');
  await tap('I have already paid');
  await tap('Yes, I have paid'); // A double tap must not answer.
  expect(screen.getByText('Have you already paid ₹5,000?')).toBeTruthy();
  await pass(1);
  await tap('No, not yet');
  expect(screen.getByText('December maintenance')).toBeTruthy();
  await pass(1);
  await tap('I have already paid');
  await pass(1);
  await tap('Yes, I have paid');
  expect(screen.getByText('Thank you, Anita')).toBeTruthy();
  await tap('Done');
  expect(screen.getByText('Being checked')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Pay|already paid/ })).toBeNull();
});

test('nothing due: no way to pay', async () => {
  const home = jest.spyOn(sample, 'getHome').mockImplementation(() => ({ secretaryName: 'Mr Das', phones: null, upi: null, missing: null, due: null, visitor: null, newHere: [] }));
  await signIn('9800000001');
  await visit('/pay');
  expect(screen.getByText('You have nothing to pay')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Pay/ })).toBeNull();
  home.mockRestore();
});

test('a resident makes one-day codes and can find them again', async () => {
  await signIn('9800000001');
  await visit('/guest-pass?code=482913'); // Only this flat's own codes.
  expect(screen).toHavePathname('/home');
  await fireEvent.press(screen.getByText('I am expecting someone'));
  await tap('Guest');
  await tap('Make a gate code');
  expect(screen.getByText('Write their name.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Their name'), ' Nilima ');
  await tap('Make a gate code');
  expect(screen).toHavePathname('/guest-pass');
  expect(screen.getByText('A code for Nilima')).toBeTruthy();
  const code = String(screen.getByText(/^\d{3} \d{3}$/).props.children);
  await tap('Send it on WhatsApp');
  expect(screen.getByText('WhatsApp opens with the code ready to send.')).toBeTruthy();
  await tap('Done');
  expect(screen).toHavePathname('/home');
  await fireEvent.press(screen.getByText('I am expecting someone'));
  expect(screen.getByText('Coming today')).toBeTruthy();
  await tap('Someone else is coming');
  await tap('Guest');
  await fireEvent.changeText(screen.getByLabelText('Their name'), 'Omar');
  await tap('Make a gate code');
  await tap('Done');
  expect(screen.getByText('Omar, Nilima')).toBeTruthy();
  await fireEvent.press(screen.getByText('I am expecting someone'));
  await fireEvent.press(screen.getByText('Nilima'));
  expect(screen.getByText(code)).toBeTruthy();
  await tap('Done');
  // The next day the codes are gone.
  jest.setSystemTime(new Date(2026, 11, 24, 9));
  await tap('See who it is');
  await tap('Let Arun in');
  await tap('Done');
  expect(screen.queryByText('Omar, Nilima')).toBeNull();
});

test('a new society: three checks, two people, then the first bills', async () => {
  await signIn('9800000004');
  expect(screen).toHavePathname('/setup');
  expect(screen.getByText('Welcome, Farida')).toBeTruthy();
  for (const path of ['/home', '/committee', '/check', '/checked', '/dues', '/old-dues', '/upi-check', '/gate']) {
    await visit(path);
    expect(screen).toHavePathname('/setup');
  }
  await tap('Open Nestly to everyone');
  expect(screen.getByText('Please check all three first.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Flats'));
  expect(screen.getByText('A-101 to A-304')).toBeTruthy();
  await tap('Yes, these are right');
  await fireEvent.press(screen.getByText('Where residents pay'));
  await fireEvent.changeText(screen.getByLabelText('UPI ID'), 'palm court');
  await tap('Use this UPI ID');
  expect(screen.getByText('This UPI ID does not look right.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('UPI ID'), ' palmcourt@bank ');
  await tap('Use this UPI ID');
  expect(screen.getByText('palmcourt@bank')).toBeTruthy();

  await fireEvent.press(screen.getByText('Committee and guards'));
  await tap('These are right');
  expect(screen.getByText(/Choose one more committee member/)).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Find a name or flat'), 'rekha');
  expect(screen.queryByText('Farida, A-101')).toBeNull();
  await fireEvent.press(screen.getByText('Rekha, A-103'));
  await tap('Committee');
  expect(screen).toHavePathname('/people');
  expect(screen.getByText('Rekha: saved.')).toBeTruthy();
  await tap('Add a person');
  await fireEvent.changeText(screen.getByLabelText('Their name'), 'Omar');
  await tap('Next');
  await tap('Guard'); // A guard needs no flat or phone, but a secret number.
  await type('12');
  await tap('Add');
  expect(screen.getByText('The secret number needs 4 digits.')).toBeTruthy();
  await type('34');
  await act(async () => void jest.advanceTimersByTime(1000));
  await tap('Add');
  expect(screen.getByText('Omar: saved.')).toBeTruthy();
  await tap('These are right');
  await tap('Open Nestly to everyone');
  expect(screen.getByText('Palm Court is ready')).toBeTruthy();
  await tap('Done');
  expect(screen).toHavePathname('/home');

  // Farida wrote the UPI ID, so she can only check old dues.
  await fireEvent.press(screen.getByRole('tab', { name: 'Committee' }));
  for (const path of ['/upi-check', '/upi']) {
    await visit(path);
    expect(screen).toHavePathname('/committee');
  }
  for (const path of ['/setup', '/people', '/check', '/checked', '/dues']) {
    await visit(path);
    expect(screen).toHavePathname('/home');
  }
  await visit('/committee');
  expect(screen.getByText('3 old dues to check')).toBeTruthy();
  await tap('Check now');
  await tap('No, change it');
  await type('4000');
  await tap('Use this amount');
  expect(screen.getByText('A-103: ₹4,000 due')).toBeTruthy();
  await tap('Undo');
  expect(screen.getByText('₹5,000')).toBeTruthy();
  await tap('Stop for now');
  await tap('ভাষা / भाषा / Language');
  await tap('Sign out');

  // Rekha confirms the UPI ID, but not her own flat's old due.
  await enter('9800000103');
  await visit('/committee');
  expect(screen.getByText('Confirm the UPI ID')).toBeTruthy();
  await tap('Check now');
  expect(screen.getByText('palmcourt@bank')).toBeTruthy();
  await tap('Yes, it is right');
  expect(screen.getByText('2 old dues to check')).toBeTruthy();
  await tap('Check now');
  await tap('Yes, it is right');
  await tap('Yes, it is right'); // A double tap answers only one.
  expect(screen.getByText('1 old due to check')).toBeTruthy();
  await act(async () => void jest.advanceTimersByTime(1000));
  await tap('Yes, it is right');
  expect(screen.getByText(/Your own flat has an old due/)).toBeTruthy();
  await tap('Done');
  expect(screen.getByText('Another committee member is needed')).toBeTruthy();
  await tap('ভাষা / भाषा / Language');
  await tap('Sign out');

  await enter('9800000004');
  await visit('/committee');
  await tap('Check now');
  await tap('Yes, it is right');
  expect(screen.getByText('The other 21 flats start with nothing due.')).toBeTruthy();
  await tap('Done');
  expect(screen.getByText('Ready for the first bills')).toBeTruthy();

  await tap('Monthly bills');
  expect(screen.getByText('January bills')).toBeTruthy();
  expect(screen.getByText('₹1,16,000 in all. To be paid by 31 January.')).toBeTruthy();
  await tap('Change the amount');
  await tap('Use this amount');
  expect(screen.getByText('Please write the amount.')).toBeTruthy();
  await type('3000');
  await tap('Use this amount');
  expect(screen.getByText('₹92,000 in all. To be paid by 31 January.')).toBeTruthy();
  await tap('Send 24 bills');
  expect(screen.getByText('January bills are sent')).toBeTruthy();
  await act(async () => void jest.advanceTimersByTime(1000));
  await tap('Done');
  expect(screen).toHavePathname('/committee');
  expect(screen.getByText('0 of 24 flats have paid')).toBeTruthy();
  await fireEvent.press(screen.getByText('Not fully paid'));
  expect(screen.getByText('₹8,000 due')).toBeTruthy(); // A-103, with ₹5,000 from before.
  await visit('/me');
  await tap('Sign out');

  await enter('9800000103');
  expect(screen.getByText('₹8,000 by 31 January')).toBeTruthy();
  await tap('Pay ₹8,000');
  expect(screen.getByText('Earlier dues')).toBeTruthy();
  expect(screen.getByText('₹5,000')).toBeTruthy();
  await visit('/me');
  await tap('Sign out');

  await enter('9800000105');
  expect(screen.getByText('₹3,000 by 31 January')).toBeTruthy();
  await visit('/bills');
  expect(screen).toHavePathname('/home');
  await tap('Pay ₹3,000');
  expect(screen.queryByText('Earlier dues')).toBeNull();
  await tap('Pay ₹3,000');
  await tap('I am not sure');
  await visit('/me');
  await tap('Sign out');

  // Rekha is on the committee, but cannot check her own payment.
  await enter('9800000103');
  await tap('Pay ₹8,000');
  await tap('Pay ₹8,000');
  await tap('Yes, it did');
  await tap('Done');
  expect(screen.getByText('Being checked')).toBeTruthy();
  await visit('/check');
  expect(screen.getByText(/From A-201, Lakhi/)).toBeTruthy();
  expect(screen.getByText('They are not sure it went through.')).toBeTruthy();
  await tap('No, I cannot find it');
  expect(screen.getByText('Every payment is checked')).toBeTruthy();
  await tap('Done');
  expect(screen.getByText('Someone from another flat must check your own payment.')).toBeTruthy();
  await visit('/me');
  await tap('Sign out');

  await enter('9800000105');
  expect(screen.getByText('We could not find your payment')).toBeTruthy();
  await tap('See what to do');
  await tap('The money left. Look again');
  expect(screen.getByText('Thank you, Lakhi')).toBeTruthy();
  await visit('/me');
  await tap('Sign out');

  await enter('9800000004');
  await visit('/committee');
  expect(screen.getByText('2 payments to check')).toBeTruthy();
  await tap('Check now');
  await tap('Yes, it is there');
  await act(async () => void jest.advanceTimersByTime(1000));
  await tap('Undo');
  await tap('Yes, it is there');
  await act(async () => void jest.advanceTimersByTime(1000));
  expect(screen.getByText('Not found before. They asked us to look again.')).toBeTruthy();
  await tap('No, I cannot find it');
  await tap('Done');
  expect(screen.getByText('1 of 24 flats have paid')).toBeTruthy();
  await visit('/me');
  await tap('Sign out');

  await enter('9800000105');
  await tap('See what to do');
  await tap('No money left. I will pay');
  expect(screen.getByText('January maintenance')).toBeTruthy();
  await visit('/me');
  await tap('Sign out');

  await enter('9800000103');
  expect(screen.getByText('Paid')).toBeTruthy();
  await visit('/receipt');
  expect(screen.getByText('PC-2027-0001')).toBeTruthy();
  expect(screen.getByText('Earlier dues')).toBeTruthy();
});

test('committee member switches between two homes', async () => {
  await signIn('9800000002');
  expect(screen).toHavePathname('/home');
  await fireEvent.press(screen.getByRole('tab', { name: 'Committee' }));
  expect(screen).toHavePathname('/committee');
  expect(screen.getByText('99 of 120 flats have paid')).toBeTruthy();
  await fireEvent.press(screen.getByRole('tab', { name: 'My home' }));
  expect(screen).toHavePathname('/home');
});

test('committee checks payments one at a time, and can undo', async () => {
  const later = () => act(async () => void jest.advanceTimersByTime(1000));
  await signIn('9800000002');
  await visit('/committee');
  await tap('Check now');
  expect(screen).toHavePathname('/check');
  expect(screen.getByText('3 payments to check')).toBeTruthy();
  expect(screen.getByText('Part payment. ₹2,500 will stay due.')).toBeTruthy();
  await tap('Skip this one');
  await later();
  expect(screen.getByText(/From C-1103, Rina/)).toBeTruthy();
  expect(screen.getByText(/No reference number was given/)).toBeTruthy();
  await tap('Yes, it is there');
  await tap('Yes, it is there'); // A double tap answers only one.
  expect(screen.getByText('2 payments to check')).toBeTruthy();
  expect(screen.getByText('C-1103 will get a receipt.')).toBeTruthy();
  await tap('Undo');
  expect(screen.getByText(/From C-1103, Rina/)).toBeTruthy();
  expect(screen.getByText('3 payments to check')).toBeTruthy();
  await later();
  await tap('Yes, it is there');
  await later();
  await tap('No, I cannot find it');
  expect(screen.getByText('We will ask B-503 to check.')).toBeTruthy();
  await later();
  expect(screen.getByText(/From A-301, Kabir/)).toBeTruthy(); // The skipped one comes back.
  await tap('Yes, it is there');
  expect(screen.getByText('Every payment is checked')).toBeTruthy();
  await tap('Done');
  expect(screen).toHavePathname('/committee');
  expect(screen.getByText('100 of 120 flats have paid')).toBeTruthy();
  expect(screen.getByText('20 flats, ₹97,500')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Check now' })).toBeNull();
});

test('committee writes the amount that really reached the bank', async () => {
  await signIn('9800000002');
  await visit('/check');
  await tap('Yes, but a different amount');
  await pass(1);
  await tap('Use this amount');
  expect(screen.getByText('Please write the amount.')).toBeTruthy();
  await type('1000');
  expect(screen.getByText('Part payment. ₹4,000 will stay due.')).toBeTruthy();
  await pass(1);
  await tap('Use this amount');
  expect(screen.getByText('A-301 will get a receipt for ₹1,000.')).toBeTruthy();
  expect(screen.getByText('2 payments to check')).toBeTruthy();
  await tap('Undo');
  expect(screen.getByText('3 payments to check')).toBeTruthy();
  await pass(1);
  await tap('Yes, but a different amount');
  await pass(1);
  await type('9000');
  expect(screen.getByText('₹4,000 more than is due. It will count for the next bill.')).toBeTruthy();
  await tap('Go back');
  expect(screen.getByText(/From A-301, Kabir/)).toBeTruthy();
});

test('committee reminds flats that have not fully paid', async () => {
  await signIn('9800000002');
  await visit('/committee');
  await fireEvent.press(screen.getByText('Not fully paid'));
  expect(screen).toHavePathname('/dues');
  expect(screen.getByText('21 flats. Only the committee sees this.')).toBeTruthy();
  expect(screen.getAllByText('To be checked')).toHaveLength(3);
  expect(screen.queryByRole('button', { name: 'Remind A-301 on WhatsApp' })).toBeNull(); // Waiting for us, not for them.
  expect(screen.queryByRole('button', { name: 'Remind B-203 on WhatsApp' })).toBeNull(); // Their own flat.
  await tap('Remind A-504 on WhatsApp');
  expect(screen.getByText('Reminder opened')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Remind A-504 on WhatsApp' })).toBeNull();
});

test('guard needs a PIN, sees only the gate, and ends the shift', async () => {
  await signIn('9800000003');
  expect(screen).toHavePathname('/duty');
  await visit('/gate');
  expect(screen).toHavePathname('/duty');
  await tap('ভাষা / भाषा / Language');
  expect(screen).toHavePathname('/language');
  await tap('English');
  expect(screen).toHavePathname('/duty');
  await tap('Bikram');
  await type('9999');
  await tap('Start my shift');
  expect(screen.getByText('This number is not right.')).toBeTruthy();
  await tap('Clear');
  await type('1234');
  await tap('Start my shift');
  expect(screen).toHavePathname('/gate');
  expect(screen.getByText('Gate 1, Bikram')).toBeTruthy();
  for (const path of ['/home', '/pay', '/receipt', '/guests', '/guest-name', '/guest-pass', '/coming', '/coming-company', '/coming-what', '/coming-cab', '/coming-done', '/check', '/checked', '/dues', '/setup', '/people', '/upi']) {
    await visit(path);
    expect(screen).toHavePathname('/gate');
  }
  await tap('ভাষা / भाषा / Language');
  await tap('End my shift');
  expect(screen).toHavePathname('/duty');
});

const startShift = async (t: (p: Phrase, ...v: string[]) => string = (p) => p) => {
  await tap('Ramesh');
  await type('1234');
  await tap(t('Start my shift'));
};
const pass = (seconds: number) => act(async () => void jest.advanceTimersByTime(seconds * 1000));
/** `more`: a delivery's company, or a cab's number, null when the guard can't read it. */
async function ask(block: string, number: string, name: string, reason = 'Guest', more: string | null = 'Flipkart') {
  await tap('New visitor');
  await tap(`Block ${block}`);
  await type(number);
  await tap('Next');
  await tap(reason);
  if (reason === 'Delivery') await tap(more!);
  if (reason === 'Cab') {
    if (more) await type(more);
    await tap(more ? 'Next' : 'I can’t read it');
  }
  await fireEvent.changeText(screen.getByLabelText('Name'), name);
  await tap('Next');
  await type('9811111111');
  await tap(`Ask ${block}-${number}`);
  expect(screen).toHavePathname('/visit-answer');
}

test('the committee adds a guard, who starts a shift with their own number', async () => {
  await signIn('9800000002');
  await visit('/guards');
  await tap('Add a guard');
  await fireEvent.changeText(screen.getByLabelText('Their name'), 'Omar');
  await tap('Next');
  await type('4321');
  await tap('Add');
  await tap('Bikram');
  await tap('Take off the list');
  await act(async () => void jest.advanceTimersByTime(1000));
  await tap('Yes, take them off');
  expect(screen).toHavePathname('/guards');
  await visit('/me');
  await tap('Sign out');
  await enter('9800000001');
  await visit('/guards');
  expect(screen).toHavePathname('/home');
  await visit('/me');
  await tap('Sign out');

  await enter('9800000003');
  expect(screen.queryByText('Bikram')).toBeNull();
  await tap('Omar');
  await type('1234');
  await tap('Start my shift');
  expect(screen.getByText('This number is not right.')).toBeTruthy();
  await tap('Clear');
  await type('4321');
  await tap('Start my shift');
  expect(screen).toHavePathname('/gate');
});

test('guard logs a visitor: each question is checked, then the flat decides', async () => {
  await signIn('9800000003');
  await startShift();
  await tap('New visitor');
  await tap('Next');
  expect(screen.getByText('Choose a block.')).toBeTruthy();
  await tap('Block A');
  await type('901');
  await tap('Next');
  expect(screen.getByText('Block A has no such flat.')).toBeTruthy();
  await tap('Clear');
  await type('301');
  await tap('Next');
  await tap('Guest');
  await tap('Next');
  expect(screen.getByText('Write the visitor’s name.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Name'), ' Tina ');
  await tap('Next');
  await type('98');
  await tap('Ask A-301');
  expect(screen.getByText('The phone number needs 10 digits.')).toBeTruthy();
  await type('11111111');
  await tap('Ask A-301');
  expect(screen.getByText('Asking A-301')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Call the flat' })).toBeNull();
  await pass(7);
  expect(screen.getByText('Let them in')).toBeTruthy();
  await tap('Done');
  expect(screen).toHavePathname('/gate');
  expect(router.canGoBack()).toBe(false);
  expect(screen.getByText('Tina, A-301')).toBeTruthy();
  expect(screen.getByText('Inside now: 3')).toBeTruthy();
});

test('the questions about a visitor can’t be skipped', async () => {
  await signIn('9800000003');
  await startShift();
  for (const path of ['/visit-why', '/visit-company', '/visit-cab', '/visit-name', '/visit-phone', '/visit-answer?id=gone']) {
    await visit(path);
    expect(screen).toHavePathname('/gate');
  }
});

test('a flat that says no, and one that never answers', async () => {
  await signIn('9800000003');
  await startShift();
  await ask('C', '204', 'Omar');
  // The guard can serve the next person while waiting, and still sees the first.
  await tap('Go back');
  expect(screen.getByText('Asking C-204')).toBeTruthy();
  await ask('B', '402', 'Leela');
  await pass(7);
  expect(screen.getByText('Do not let in')).toBeTruthy();
  await tap('Done');
  await pass(60);
  expect(screen.getByText('No answer. Call the flat.')).toBeTruthy();
  await tap('Open');
  await tap('Call the flat');
  await tap('No one answered');
  expect(screen.getByText('Do not let in')).toBeTruthy();
  await tap('Done');
  expect(screen.getByText('Inside now: 2')).toBeTruthy(); // Neither came in.
  await ask('C', '204', 'Omar');
  await pass(61);
  await tap('Call the flat');
  await tap('They said yes');
  expect(screen.getByText('Let them in')).toBeTruthy();
  await tap('Done');
  expect(screen.getByText('Inside now: 3')).toBeTruthy();
});

test('a parcel left at the gate: kept for the flat, ticked off, and taken back when that was wrong', async () => {
  await signIn('9800000202');
  await tap('See who it is');
  expect(screen.getByText('Delivery: Amazon')).toBeTruthy();
  await tap('Leave it at the gate');
  expect(screen.getByText('The guard will keep your parcel')).toBeTruthy();
  await tap('Done');
  await fireEvent.press(screen.getByText('Parcels at the gate'));
  await tap('I have the parcel Ajoy brought');
  expect(screen.getByText('No parcel is waiting for you.')).toBeTruthy();
  await pass(1);
  await tap('Undo');
  expect(button('I have the parcel Ajoy brought')).toBeTruthy();
  await pass(1);
  await tap('I have the parcel Ajoy brought');
  await tap('Go back');
  expect(screen.queryByText('Parcels at the gate')).toBeNull();
  await screen.unmount();
  kept.clear();

  await signIn('9800000001'); // Arun is here for a repair: nothing to leave.
  await tap('See who it is');
  expect(screen.queryByRole('button', { name: 'Leave it at the gate' })).toBeNull();
  await screen.unmount();
  kept.clear();

  await signIn('9800000003');
  await startShift();
  await ask('B', '402', 'Leela', 'Delivery');
  await pass(7);
  expect(screen.getByText('Keep the parcel')).toBeTruthy();
  expect(screen.getByText('They do not go in.')).toBeTruthy();
  await tap('Done');
  expect(screen.getByText('Parcels to collect: 1')).toBeTruthy();
  expect(screen.getByText('Inside now: 2')).toBeTruthy(); // Leela is not inside.
  await tap('B-402 has collected the parcel');
  expect(screen.getByText('B-402 has its parcel.')).toBeTruthy();
  expect(screen.getByText('Parcels to collect: 0')).toBeTruthy();
  await tap('Undo');
  expect(screen.getByText('Parcels to collect: 1')).toBeTruthy();

  await ask('C', '204', 'Omar', 'Delivery'); // By phone, then the flat changes its mind.
  await pass(61);
  await tap('Call the flat');
  await tap('Leave it at the gate');
  await tap('Done');
  expect(screen.getByText('Parcels to collect: 2')).toBeTruthy();
  await tap('A flat changed its answer');
  await fireEvent.press(screen.getByRole('button', { name: /^Omar, C-204/ }));
  expect(screen.getByText('What does C-204 say now?')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Keep the parcel' })).toBeNull();
  await pass(1);
  await tap('Let them in');
  await tap('Done');
  expect(screen.getByText('Parcels to collect: 1')).toBeTruthy();
  expect(screen.getByText('Inside now: 3')).toBeTruthy();
});

test('a delivery or cab a home expects: added, shown on home, and taken off', async () => {
  await signIn('9800000001');
  await fireEvent.press(screen.getByText('I am expecting someone'));
  await tap('Delivery');
  await tap('Amazon');
  await fireEvent.press(button('Let them come to my door'));
  await fireEvent.press(button('Done')); // A double tap makes one.
  await act(async () => {});
  await visit('/guests');
  expect(screen.getAllByRole('button', { name: /^Amazon/ })).toHaveLength(1);
  await pass(1);
  await tap('Someone else is coming');
  await tap('Delivery');
  await tap('Amazon');
  await tap('Keep it at the gate'); // The same one, with another answer.
  expect(screen.getByText('The guard will keep it at the gate for you.')).toBeTruthy();
  await tap('Go back');
  await pass(1);
  await visit('/coming');
  await tap('Cab');
  await type('48');
  await tap('Let this cab in');
  expect(screen.getByText('The number needs 4 digits.')).toBeTruthy();
  await type('21');
  await tap('Let this cab in');
  expect(screen.getByText('The guard will let them in without asking you.')).toBeTruthy();
  await tap('Done');
  expect(screen.getByText('Cab, number ending 4821, Amazon')).toBeTruthy();
  await fireEvent.press(screen.getByText('I am expecting someone'));
  await fireEvent.press(screen.getByText('Cab, number ending 4821'));
  await tap('It is not coming');
  expect(screen).toHavePathname('/home');
  expect(screen.getByText('Taken off. If it comes, the guard asks you.')).toBeTruthy();
  expect(screen.queryByText(/4821/)).toBeNull();
  await visit('/coming-what?company=Anyone');
  expect(screen).toHavePathname('/home');
  jest.setSystemTime(new Date(2026, 11, 24, 9)); // Tomorrow it no longer counts.
  await visit('/guests');
  expect(screen).toHavePathname('/coming');
});

test('the gate knows at once what a flat expects, once, and only when the company or number fits', async () => {
  await signIn('9800000003');
  await startShift();
  await ask('C', '204', 'Hari', 'Delivery', 'Swiggy');
  expect(screen.getByText('Let them in')).toBeTruthy(); // No waiting.
  expect(screen.getByText('The flat said this before they came.')).toBeTruthy();
  expect(screen.getByText('Delivery: Swiggy')).toBeTruthy();
  await tap('Done');
  expect(screen.getByText(/^Delivery: Swiggy, came/)).toBeTruthy();
  await ask('C', '204', 'Hari', 'Delivery', 'Swiggy'); // Used.
  expect(screen.getByText('Asking C-204')).toBeTruthy();
  await tap('Go back');
  await ask('C', '204', 'Omar', 'Cab', '4822');
  expect(screen.getByText('Omar, Cab, number ending 4822')).toBeTruthy();
  expect(screen.getByText('Asking C-204')).toBeTruthy();
  await tap('Go back');
  await ask('C', '204', 'Omar', 'Cab', '4821');
  expect(screen.getByText('Let them in')).toBeTruthy();
  await tap('Done');
  await ask('C', '204', 'Omar', 'Cab', null);
  expect(screen.getByText('Asking C-204')).toBeTruthy();
  await tap('Go back');
  await ask('C', '204', 'Ajoy', 'Delivery', 'Amazon');
  expect(screen.getByText('Keep the parcel')).toBeTruthy();
  await tap('Done');
  expect(screen.getByText(/^Amazon\. .*Brought by Ajoy\.$/)).toBeTruthy();
});

test('daily help: a home turns messages about one person on and off', async () => {
  await signIn('9800000001');
  await visit('/helper?id=h1');
  await act(async () => {});
  expect(screen.getByText('Do you want a message when Lakshmi comes and when they leave?')).toBeTruthy(); // Off at the start.
  await tap('Yes, tell us');
  expect(screen.getByText('Your home gets a message when Lakshmi comes and when they leave.')).toBeTruthy();
  await fireEvent.press(button('Stop these messages')); // A double tap doesn't turn it off again.
  expect(button('Stop these messages')).toBeTruthy();
  await pass(1);
  await tap('Stop these messages');
  expect(button('Yes, tell us')).toBeTruthy();
});

test('water: the guard writes down when it comes and stops, and the home sees it', async () => {
  await signIn('9800000001');
  expect(screen.getByText('Came 6:05 in the morning')).toBeTruthy();
  await fireEvent.press(screen.getByText('Water'));
  expect(screen.getByText('Water came today')).toBeTruthy();
  expect(screen.getByText('6:00 in the morning to 8:00 in the morning')).toBeTruthy();
  expect(screen.getByText('Came on 6 of the last 7 days')).toBeTruthy();
  expect(screen.getByText('From 6:20 in the morning. Nobody wrote down when it stopped.')).toBeTruthy(); // Five days ago.
  await tap('See the last 30 days');
  expect(screen.getByText('Came on 29 of the last 30 days')).toBeTruthy();
  expect(screen.getByText('No water written down')).toBeTruthy();
  expect(screen.queryByText('Change the usual times')).toBeNull(); // The committee's.
  await visit('/water-times');
  expect(screen).toHavePathname('/home');
  await visit('/me');
  await tap('Sign out');

  await enter('9800000003');
  await startShift();
  await tap('Water has come');
  expect(screen.getByText('Water came at 9:00 in the morning.')).toBeTruthy();
  await fireEvent.press(button('Water has stopped')); // A double tap doesn't stop it.
  expect(button('Water has stopped')).toBeTruthy();
  await pass(1);
  await tap('Undo');
  expect(button('Water has come')).toBeTruthy();
  await pass(1);
  await tap('Water has come');
  await pass(20 * 60);
  await tap('Water has stopped');
  expect(screen.getByText('Water stopped at 9:20 in the morning.')).toBeTruthy();
  await pass(1);
  await tap('Undo');
  expect(button('Water has stopped')).toBeTruthy();
  await visit('/me');
  await tap('End my shift');
  await tap('Sign out');
  await enter('9800000001');
  expect(screen.getByText('Running since 9:00 in the morning')).toBeTruthy();
  await fireEvent.press(screen.getByText('Water'));
  expect(screen.getByText('Water is running now')).toBeTruthy();
});

test('water: the committee writes the usual times, and without any the app says nothing about water', async () => {
  await signIn('9800000002');
  await visit('/water');
  await tap('Change the usual times');
  await tap('Take off 6:00 in the morning to 8:00 in the morning');
  await fireEvent.press(button('Take off 5:00 in the evening to 6:30 in the evening')); // It moved up under the finger.
  expect(button('Take off 5:00 in the evening to 6:30 in the evening')).toBeTruthy();
  await pass(1);
  await tap('Undo');
  expect(button('Take off 6:00 in the morning to 8:00 in the morning')).toBeTruthy();
  await pass(1);
  await tap('Take off 5:00 in the evening to 6:30 in the evening');
  await pass(1);
  await tap('Undo');
  await pass(1);
  await tap('Take off 6:00 in the morning to 8:00 in the morning');
  await tap('Add another time');
  await tap('In the morning');
  await tap('6:00 in the morning');
  await tap('8:00 in the morning');
  await pass(1);
  expect(screen.queryByText('Undo')).toBeNull(); // It could run into the new time.
  await tap('Add another time');
  await tap('In the evening');
  await tap('6:00 in the evening');
  await tap('7:00 in the evening');
  expect(screen.getByText('This runs into a time that is already on the list.')).toBeTruthy();
  await tap('Go back');
  await tap('7:30 in the evening');
  await pass(1);
  await tap('8:00 in the evening');
  expect(screen).toHavePathname('/water-times');
  expect(screen.queryByText('Undo')).toBeNull();
  for (const time of ['6:00 in the morning to 8:00 in the morning', '5:00 in the evening to 6:30 in the evening', '7:30 in the evening to 8:00 in the evening']) {
    await pass(1);
    await tap(`Take off ${time}`);
  }
  expect(screen.getByText(/^No times yet/)).toBeTruthy();
  await visit('/water-time?from=nonsense');
  expect(screen.getByText('In which part of the day?')).toBeTruthy();
  await visit('/home');
  expect(screen.queryByText('Water')).toBeNull();
  await visit('/me');
  await tap('Sign out');
  await enter('9800000003');
  await startShift();
  expect(screen.queryByText('Water has come')).toBeNull();
});

test('emergency: opening it calls nobody, and a family member can be added, changed and taken off', async () => {
  await signIn('9800000001');
  await tap('Emergency');
  expect(screen).toHavePathname('/emergency');
  expect(screen.queryByText(/Your phone will ring/)).toBeNull();
  await tap('Call the guard');
  expect(screen.getByText('Your phone will ring the guard now.')).toBeTruthy();
  await tap('Call 112');
  expect(screen.getByText('Your phone will ring 112 now.')).toBeTruthy();
  await tap('Add a family member to call');
  await tap('Next');
  expect(screen.getByText('Write their name.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Their name'), ' Mina ');
  await tap('Next');
  await type('12');
  await tap('Save');
  expect(screen.getByText('The phone number needs 10 digits.')).toBeTruthy();
  await tap('Clear');
  await type('9833333333');
  await tap('Save');
  expect(screen).toHavePathname('/emergency');
  await tap('Call Mina');
  expect(screen.getByText('Your phone will ring Mina now.')).toBeTruthy();
  await act(async () => router.back());
  expect(screen).toHavePathname('/home'); // Not the questions again.
  await tap('Emergency');
  await tap('Change the family member');
  await tap('Take them off');
  await pass(1);
  await tap('No, keep them');
  await pass(1);
  await tap('Take them off');
  await pass(1);
  await tap('Yes, take them off');
  await tap('Emergency');
  expect(screen.queryByRole('button', { name: 'Call Mina' })).toBeNull();
  expect(button('Add a family member to call')).toBeTruthy();
});

test('privacy: nothing opens before a yes, and a yes can be taken back', async () => {
  agreeing.byItself = false;
  await signIn('9800000001');
  expect(screen).toHavePathname('/consent');
  await visit('/home');
  expect(screen).toHavePathname('/consent');
  expect(screen.getByText('What we keep, and why')).toBeTruthy();
  await tap('ভাষা / भाषा / Language'); // They must be able to read it.
  await tap('हिन्दी');
  expect(screen.getByText(translate('hi', 'What we keep, and why'))).toBeTruthy();
  await tap('ভাষা / भाषा / Language');
  await tap('English');
  await tap('No, sign out');
  expect(screen).toHavePathname('/');
  await enter('9800000001');
  await pass(1);
  await tap('I agree');
  expect(screen).toHavePathname('/home');
  await screen.unmount();
  await open(); // Asked once, not each time the app opens.
  expect(screen).toHavePathname('/home');

  await visit('/me');
  await tap('Privacy');
  expect(screen.getByText('You agreed on 23 December 2026.')).toBeTruthy();
  await tap('I no longer agree');
  await pass(1);
  await tap('No, keep using Nestly');
  await pass(1);
  await tap('I no longer agree');
  await pass(1);
  await tap('Yes, close Nestly for me');
  expect(screen).toHavePathname('/');

  await enter('9800000002');
  await pass(1);
  await tap('I agree');
  await visit('/work');
  expect(screen.getByText('1 stopped using Nestly')).toBeTruthy();
  await visit('/residents');
  await fireEvent.press(screen.getByText('Sarah, B-402'));
  expect(screen.getByText(/^They stopped agreeing to the privacy page on 23 December/)).toBeTruthy();
});

test('privacy: each guard agrees for themselves, on the phone they share', async () => {
  agreeing.byItself = false;
  await signIn('9800000003');
  await startShift();
  expect(screen).toHavePathname('/consent');
  expect(screen.getByText('The committee sees your name and your shifts.')).toBeTruthy();
  await tap('No, end my shift');
  expect(screen).toHavePathname('/duty');
  await startShift();
  await pass(1);
  await tap('I agree');
  expect(screen).toHavePathname('/gate');
  await visit('/me');
  await tap('Privacy');
  await tap('I no longer agree');
  await pass(1);
  await tap('Yes, close Nestly for me');
  expect(screen).toHavePathname('/duty');
  await startShift();
  expect(screen).toHavePathname('/consent');
});

test('a guest code works once', async () => {
  await signIn('9800000003');
  await startShift();
  const use = async (code: string) => {
    await type(code);
    await tap('Check the code');
    await pass(1);
  };
  await tap('Guest has a code');
  await use('111111');
  expect(screen.getByText('This code is not right.')).toBeTruthy();
  await tap('Clear');
  await use('730164');
  expect(screen.getByText('This code was for another day.')).toBeTruthy();
  await tap('Clear');
  await use('482913');
  expect(screen.getByText('Let them in')).toBeTruthy();
  expect(screen.getByText('Nilima, B-402')).toBeTruthy();
  await tap('Done');
  await tap('Guest has a code');
  await use('482913');
  expect(screen.getByText('This code was already used.')).toBeTruthy();
});

test('guard records an exit, can undo it, and the next guard sees who is inside', async () => {
  await signIn('9800000003');
  await startShift();
  await tap('Record that Priya has left');
  await fireEvent.press(button('Record that Dipak has left')); // A double tap records only one.
  expect(screen.getByText('Inside now: 1')).toBeTruthy();
  await tap('Undo');
  expect(screen.getByText('Inside now: 2')).toBeTruthy();
  await pass(1);
  await tap('Record that Priya has left');
  expect(screen.getByText('Priya has left.')).toBeTruthy();
  await tap('ভাষা / भाषा / Language');
  await tap('End my shift');
  await tap('Bikram');
  await type('1234');
  await tap('Start my shift');
  expect(screen.getByText('Inside now: 1')).toBeTruthy();
  expect(screen.queryByText('Priya, C-204')).toBeNull();
});

test('daily help: a home adds someone, the guard lets them in with one tap, and the home sees the day', async () => {
  await signIn('9800000001');
  await fireEvent.press(screen.getByText('Daily help'));
  expect(screen).toHavePathname('/helpers');
  await tap('Add another person');
  await tap('Driver');
  await tap('Next');
  expect(screen.getByText('Write their name.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Their name'), ' Hari ');
  await tap('Next');
  await type('9800000301');
  await tap('Add them');
  expect(screen.getByText('This number is already on your list.')).toBeTruthy();
  await tap('Clear');
  await type('98');
  await tap('Add them');
  expect(screen.getByText('The phone number needs 10 digits.')).toBeTruthy();
  await tap('Clear');
  await pass(1);
  await type('9800000310');
  await tap('Add them');
  expect(screen).toHavePathname('/helpers');
  expect(screen.getByText('Added. The guard asks Hari once, then lets them in.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Hari'));
  expect(screen.getByText('When Hari next comes, the guard asks them if they work for your home.')).toBeTruthy();
  expect(screen.queryByText(/came on/)).toBeNull();
  await tap('Go back');
  await act(async () => router.back());
  expect(screen).toHavePathname('/home'); // Back can't add them again.
  await visit('/me');
  await tap('Sign out');

  await enter('9800000003');
  await tap('Ramesh');
  await type('1234');
  await tap('Start my shift');
  await visit('/helpers');
  expect(screen).toHavePathname('/gate');
  await tap('Daily help');
  expect(screen.getByText('House help, B-402, B-203')).toBeTruthy(); // One person, two homes, one row.
  expect(screen.queryByText(/9800000310/)).toBeNull();
  await tap('Record that Jonali has come'); // The wrong name.
  expect(screen.getByText('Ask them: do you work for A-301?')).toBeTruthy();
  await tap('Go back');
  expect(button('Record that Jonali has come')).toBeTruthy(); // Nothing was saved.
  await pass(1);
  await tap('Record that Jonali has come');
  await pass(1);
  await tap('No, they do not');
  expect(screen.getByText('Jonali is not daily help here. Use New visitor.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Record that Jonali has come' })).toBeNull();
  await pass(1);
  await tap('Undo');
  expect(button('Record that Jonali has come')).toBeTruthy();
  await pass(1);
  await tap('Record that Hari has come');
  await pass(1);
  await tap('Yes, they do');
  await fireEvent.press(button('Record that Hari has left')); // A double tap.
  expect(button('Record that Hari has left')).toBeTruthy();
  await tap('Go back');
  expect(button('Daily help, 1 inside')).toBeTruthy();
  await pass(3600);
  await tap('Daily help, 1 inside');
  await tap('Record that Hari has left');
  expect(screen.getByText('Hari has left.')).toBeTruthy();
  await tap('Go back');
  await visit('/me');
  await tap('End my shift');
  await screen.unmount();
});

test('who came to my home: visitors and daily help by day, and only for people who live there', async () => {
  await signIn('9800000001');
  expect(screen.getByText('B-402, Green View')).toBeTruthy();
  await tap('See who it is');
  await tap('Let Arun in');
  await tap('Done');
  await tap('Who came to my home');
  expect(screen).toHavePathname('/who-came');
  expect(screen.getByText(/Only people who live in B-402 see this list/)).toBeTruthy();
  expect(screen.getAllByRole('heading').slice(1, 4).map((h) => h.props.children)).toEqual(['Today', 'Yesterday', 'Monday, 21 December']);
  expect(screen.getByText('Arun, Repair')).toBeTruthy();
  expect(screen.getByText('Came 9:00 in the morning')).toBeTruthy();
  expect(screen.getByText('6:10 in the evening to 9:40 in the evening')).toBeTruthy();
  expect(screen.getByText('Did not come in')).toBeTruthy();
  expect(screen.getByText('Left at the gate')).toBeTruthy();
  expect(screen.getAllByText('Lakshmi, House help').length).toBeLessThan(8);
  expect(screen.queryByText(/No one answered/)).toBeNull(); // Nine days ago.
  await tap('See older days');
  expect(screen.getByText('No one answered. They did not come in.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'See older days' })).toBeNull();
  await tap('Go back');
  expect(screen).toHavePathname('/home');
});

test('daily help: the days they came, and taking them off the list', async () => {
  await signIn('9800000001');
  await visit('/helper?id=h3'); // Another flat's.
  expect(screen).toHavePathname('/home');
  await visit('/helper?id=h1');
  await act(async () => {});
  expect(screen.getByText('December: came on 19 days')).toBeTruthy(); // 1 to 22 December without three Sundays.
  expect(screen.getAllByText('7:10 in the morning to 9:10 in the morning')).toHaveLength(19);
  await tap('See November');
  expect(screen.getByText(/^November: came on/)).toBeTruthy();
  await tap('They no longer come');
  await pass(1);
  await tap('No, keep them');
  await pass(1);
  await tap('They no longer come');
  await pass(1);
  await tap('Yes, take them off');
  expect(screen).toHavePathname('/home');
  expect(screen.getByText('Lakshmi is off your list.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Daily help'));
  expect(screen).toHavePathname('/helper-kind');
});

test('stays signed in after a restart, and signing out forgets it', async () => {
  await signIn('9800000001', 'bn');
  await screen.unmount();
  await open();
  expect(screen).toHavePathname('/home');
  expect(screen.getByText('সুপ্রভাত, Sarah')).toBeTruthy();
  await tap('ভাষা / भाषा / Language');
  await tap(translate('bn', 'Sign out'));
  expect(screen).toHavePathname('/');
  expect(kept.has('nestly.account')).toBe(false);
});

const leave = async () => {
  await visit('/me');
  await tap('Sign out');
};

test('society accounts: an expense is added with its bill, seen by everyone, and cancelled with a reason', async () => {
  jest.mocked(ImagePicker).launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///bill.jpg' }] } as never);
  await signIn('9800000001');
  await fireEvent.press(screen.getByText('Society accounts'));
  expect(screen.getByText('₹4,95,000')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Add an expense' })).toBeNull();
  await tap('November');
  expect(screen.getByText('₹5,04,500')).toBeTruthy();
  await fireEvent.press(screen.getByText('Water tankers'));
  await fireEvent.press(screen.getByText('22 November'));
  expect(screen.getByText('₹24,000')).toBeTruthy();
  expect(screen.getByLabelText('Photo of the bill')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Cancel it/ })).toBeNull();
  await visit('/expense-amount');
  expect(screen).toHavePathname('/home');
  await leave();

  await enter('9800000002');
  await visit('/work');
  await fireEvent.press(screen.getByText('Add an expense'));
  await tap('Next');
  expect(screen.getByText('Please write the amount.')).toBeTruthy();
  await type('1200');
  await tap('Next');
  await tap('Something else');
  await tap('Next');
  expect(screen.getByText('Write what it was for.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('In a few words'), 'Puja flowers');
  await tap('Next');
  await tap('Another day');
  await type('24122026');
  await tap('Next');
  expect(screen.getByText(/up to today/)).toBeTruthy();
  await tap('Clear');
  await type('02112026');
  await tap('Next');
  await tap('Save the expense');
  expect(screen.getByText('Save it without a bill?')).toBeTruthy();
  await pass(1);
  await tap('No, add a photo');
  await tap('Use a photo I have');
  await pass(1);
  await tap('Save the expense');
  expect(screen.getByText('₹1,200 is saved')).toBeTruthy();
  await pass(1);
  await tap('Done');
  expect(screen).toHavePathname('/accounts');
  expect(screen.getByText('₹5,05,700')).toBeTruthy(); // Opens on the month it was paid in.
  await leave();

  await enter('9800000001');
  await visit('/accounts?month=2026-11');
  await fireEvent.press(screen.getByText('Something else'));
  expect(screen.getByText('Puja flowers')).toBeTruthy();
  expect(screen.getByText(/Written by Anita on 23 December/)).toBeTruthy();
  await leave();

  await enter('9800000002');
  await visit('/expense?id=e12');
  await tap('That was a mistake. Cancel it');
  await pass(1);
  await tap('The amount was wrong');
  expect(screen.getByText(/^Cancelled\. The amount was wrong\./)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Cancel it/ })).toBeNull();
  await visit('/accounts?month=2026-11');
  expect(screen.getByText('₹5,04,500')).toBeTruthy();
});

test('an expense without a bill says so, and the month can be sent as a report', async () => {
  await signIn('9800000002');
  await visit('/expense-bill?amount=1000&kind=Gardening&paidOn=2026-12-20');
  await tap('Save the expense');
  await pass(1);
  await tap('Yes, save it without a bill');
  expect(screen.getByText('₹1,000 is saved')).toBeTruthy();
  await pass(1);
  await tap('Done');
  await fireEvent.press(screen.getByText('Gardening'));
  expect(screen.getByText('No bill')).toBeTruthy();
  await visit('/accounts?month=2026-12');
  await fireEvent.press(screen.getByText('Expense report'));
  expect(screen.getByText('Expenses in December 2026')).toBeTruthy();
  expect(screen.getByText('20 December. No bill')).toBeTruthy();
  jest.mocked(sharePage).mockResolvedValueOnce(false);
  await tap('Send or print the report');
  expect(screen.getByText('The report could not be made. Please try again.')).toBeTruthy();
  await pass(1);
  await tap('Send or print the report');
  const [page, name] = jest.mocked(sharePage).mock.lastCall!;
  expect(name).toBe('Green View expenses 2026-12');
  expect(page).toContain('Gardening');
  expect(screen.queryByText(/could not be made/)).toBeNull();
});

test('the monthly statement: checked against the bank, published for everyone, then fixed', async () => {
  await signIn('9800000001');
  await visit('/statements');
  expect(screen.getByText('The committee has not published a statement yet.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Make the statement/ })).toBeNull();
  await visit('/statement-check?month=2026-11');
  expect(screen).toHavePathname('/home');
  await leave();

  await enter('9800000002');
  await visit('/work');
  expect(screen.getByText('One to make')).toBeTruthy();
  await fireEvent.press(screen.getByText('Monthly statements'));
  await tap('Correct this balance');
  await tap('Save');
  expect(screen.getByText('Please write the amount.')).toBeTruthy();
  await type('297000');
  await pass(1);
  await tap('Save');
  expect(screen.getByText('₹2,97,000')).toBeTruthy();
  await tap('Make the statement for November');
  await tap('Yes, there was more');
  await tap('Next');
  expect(screen.getByText('Please write the amount.')).toBeTruthy();
  await type('400');
  await tap('Next');
  await fireEvent.changeText(screen.getByLabelText('In a few words'), 'Bank interest');
  await tap('Next');
  expect(screen.getByText('Does your bank show ₹3,92,900 at the end of 30 November?')).toBeTruthy();
  await tap('No, it is different');
  expect(screen.getByText('Do not publish it yet')).toBeTruthy();
  await tap('Go back');
  await tap('Yes, publish it');
  expect(screen.getByText('The statement for November is published')).toBeTruthy();
  await pass(1);
  await tap('Done');
  expect(screen.queryByRole('button', { name: 'Correct this balance' })).toBeNull();
  expect(screen.getByText('You can make the statement for December from 1 January.')).toBeTruthy();
  await visit('/expense?id=e7');
  await tap('That was a mistake. Cancel it');
  expect(screen.getByText(/The statement for November is already out/)).toBeTruthy();
  await pass(1);
  await tap('It was added twice');
  await leave();

  await enter('9800000001');
  await fireEvent.press(screen.getByText('Society accounts'));
  await fireEvent.press(screen.getByText('Monthly statements'));
  await fireEvent.press(screen.getByText('November 2026'));
  expect(screen.getByText('Other money received: Bank interest')).toBeTruthy();
  expect(screen.getByText('−₹5,04,500')).toBeTruthy(); // As published, although an expense was cancelled since.
  expect(screen.getByText(/Published by Anita on 23 December/)).toBeTruthy();
});

test('a notice: written, read by a resident, taken down', async () => {
  await signIn('9800000001');
  expect(screen.getByText(/^No water on 24 December.*…$/)).toBeTruthy();
  await visit('/notice-write');
  expect(screen).toHavePathname('/home');
  await fireEvent.press(screen.getByText('Notices'));
  expect(screen.getByText(/Please store some water the evening before\.$/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Write a notice' })).toBeNull();
  await tap('Go back');
  expect(screen.queryByText(/No water/)).toBeNull(); // Read, so no longer on home.
  await leave();

  await enter('9800000002');
  await visit('/work');
  await fireEvent.press(screen.getByText('Notices'));
  await tap('Write a notice');
  await tap('Next');
  expect(screen.getByText('Write the notice first.')).toBeTruthy();
  await pass(1);
  await fireEvent.changeText(screen.getByLabelText('Your notice'), 'Lift off at 5');
  await tap('Next');
  await tap('Change it');
  expect(screen.getByDisplayValue('Lift off at 5')).toBeTruthy();
  await pass(1);
  await tap('Next');
  await pass(1);
  await tap('Send to every flat');
  await pass(1);
  await tap('Done');
  expect(screen).toHavePathname('/notices');
  await leave();

  await enter('9800000001');
  expect(screen.getByText('Lift off at 5')).toBeTruthy();
  await leave();

  await enter('9800000002');
  await visit('/notices');
  await fireEvent.press(screen.getAllByRole('button', { name: 'Take it down' })[0]);
  await pass(1);
  await tap('Yes, take it down');
  expect(screen.queryByText('Lift off at 5')).toBeNull();
  await leave();
  await enter('9800000001');
  expect(screen.queryByText('Lift off at 5')).toBeNull();
});

test('something broken: reported with a photo, answered, and followed', async () => {
  const camera = jest.mocked(ImagePicker);
  camera.requestCameraPermissionsAsync.mockResolvedValue({ granted: false } as never);
  camera.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///tap.jpg' }] } as never);
  await signIn('9800000001');
  await fireEvent.press(screen.getByText('Something is broken'));
  expect(screen).toHavePathname('/problem-kind'); // Nothing to follow yet.
  await tap('The lift');
  expect(screen.getByText('What is the trouble?')).toBeTruthy();
  await tap('Tell the committee');
  expect(screen.getByText('Write where it is.')).toBeTruthy();
  await pass(1);
  await tap('Go back');
  await tap('Water');
  await tap('My flat');
  await tap('Take a photo');
  expect(camera.launchCameraAsync).not.toHaveBeenCalled();
  expect(screen.getByText(/cannot use the camera/)).toBeTruthy();
  await pass(1);
  await tap('Use a photo I have');
  expect(screen.getByLabelText('Photo of what is broken')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('What is wrong'), 'Tap drips');
  await pass(1);
  await tap('Tell the committee');
  expect(screen.getByText('We have told the committee')).toBeTruthy();
  await pass(1);
  await tap('Done');
  expect(screen.getByText('Waiting for an answer')).toBeTruthy();
  for (const path of ['/problems-all', '/problem?id=b1']) {
    await visit(path);
    expect(screen).toHavePathname('/home');
  }
  await leave();

  await enter('9800000002');
  await visit('/committee');
  expect(screen.getByText('2 to answer')).toBeTruthy();
  await fireEvent.press(screen.getByText('Broken things'));
  await fireEvent.press(screen.getByText('Tap drips'));
  expect(screen.getByLabelText('Photo of what is broken')).toBeTruthy();
  await tap('It is fixed');
  await pass(1);
  await tap('Undo');
  await pass(1);
  await tap('Someone is coming to fix it');
  expect(screen.getByText('You said someone is coming.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Someone is coming to fix it' })).toBeNull();
  await leave();

  await enter('9800000001');
  await fireEvent.press(screen.getByText('Being fixed'));
  await fireEvent.press(screen.getByText('Tap drips'));
  await tap('It is fixed');
  await pass(1);
  await tap('It is still broken');
  await leave();
  await enter('9800000002');
  await visit('/problems-all');
  expect(screen.getByText('It is still broken')).toBeTruthy();
});

test('tenants see the accounts only after the committee turns it on', async () => {
  await signIn('9800000005');
  expect(screen.queryByText('Society accounts')).toBeNull();
  for (const path of ['/accounts', '/expenses?month=2026-12&kind=Repairs', '/expense?id=e1', '/statements', '/statement?month=2026-11', '/settings-tenants']) {
    await visit(path);
    expect(screen).toHavePathname('/home');
  }
  await leave();

  await enter('9800000002');
  await visit('/settings');
  await fireEvent.press(screen.getByText('Accounts for tenants'));
  expect(screen.getByText('Only owners and the committee can see “Society accounts”.')).toBeTruthy();
  await tap('Turn it on');
  expect(screen.getByText('Owners and tenants can see “Society accounts”.')).toBeTruthy();
  await leave();

  await enter('9800000005');
  await fireEvent.press(screen.getByText('Society accounts'));
  expect(screen).toHavePathname('/accounts');
});

test('a person’s home: owner, tenant or family', async () => {
  await signIn('9800000004');
  await visit('/people');
  await fireEvent.press(screen.getByText('Joseph, A-104'));
  expect(screen.getByText(/Tenant$/)).toBeTruthy();
  await tap('Change owner or tenant');
  expect(screen.getByText('Is Joseph the owner or a tenant?')).toBeTruthy();
  await tap('Owner');
  expect(screen).toHavePathname('/people');
  expect(screen.getByText('Joseph: saved.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Joseph, A-104'));
  expect(screen.getByText(/Owner$/)).toBeTruthy();
});

test('moving in: added in four questions, signs in, and sees what the flat owes', async () => {
  await signIn('9800000001');
  for (const path of ['/person-name', '/person-role', '/person-flat', '/person-home', '/person-phone']) {
    await visit(path);
    expect(screen).toHavePathname('/home');
  }
  await leave();

  await enter('9800000002');
  await visit('/resident?id=p8');
  await tap('They have moved out');
  await pass(1);
  await tap('Yes, they have moved out');
  await visit('/residents');
  await pass(1);
  await tap('Add a person');
  await fireEvent.changeText(screen.getByLabelText('Their name'), 'Nila');
  await tap('Next');
  expect(screen.queryByRole('button', { name: /^Guard/ })).toBeNull();
  await tap('Resident');
  await tap('Block A');
  await type('102');
  await tap('Next');
  expect(screen.getByText('Living in A-102 now: Omar. If someone has left, move them out too.')).toBeTruthy();
  await tap('Go back');
  await tap('Clear');
  await type('301');
  await tap('Next');
  expect(screen.queryByText(/^Living in/)).toBeNull();
  await pass(1);
  await tap('Tenant');
  await type('9800000001');
  await tap('Add');
  expect(screen.getByText('This number is already on the list.')).toBeTruthy();
  await tap('Clear');
  await type('9811111111');
  await tap('Add');
  expect(screen.getByText('Nila is not added yet')).toBeTruthy();
  expect(screen.getByText('A-301 already owes ₹5,000. They will see this and be asked to pay it.')).toBeTruthy();
  await pass(1);
  await tap('Done');
  expect(screen.getAllByText('Nila, A-301')).toHaveLength(1);
  await visit('/person-role?id=p8'); // Roles of people already listed are not changed here.
  expect(screen).toHavePathname('/residents');
  await fireEvent.press(screen.getByText('Nila, A-301'));
  expect(screen).toHavePathname('/second-yes');
  expect(screen.queryByRole('button', { name: 'Yes, add them' })).toBeNull(); // Not by the one who asked.
  await leave();

  await tap('English');
  await type('9811111111');
  await tap('Send me a code');
  expect(screen.getByText(/not on the society’s list/)).toBeTruthy(); // Not yet.
  await tap('Go back');
  await enter('9800000200');
  await visit('/second-yes');
  expect(screen.getByText('Should Nila be added to A-301?')).toBeTruthy();
  expect(screen.getByText('Anita asked for this on 23 December.')).toBeTruthy();
  await tap('Yes, add them');
  expect(screen.getByText('Nila is added')).toBeTruthy();
  await leave();

  await enter('9811111111');
  expect(screen).toHavePathname('/home');
  expect(button('Pay ₹5,000')).toBeTruthy();
});

test('a home is told when the committee adds someone to it', async () => {
  await signIn('9800000002');
  await visit('/residents');
  await tap('Add a person');
  await fireEvent.changeText(screen.getByLabelText('Their name'), 'Nila');
  await tap('Next');
  await tap('Resident');
  await tap('Block B');
  await type('402');
  await tap('Next');
  await pass(1);
  await tap('Family');
  await type('9811111111');
  await tap('Add');
  await leave();
  await enter('9800000001');
  expect(screen.queryByText(/^New in your home/)).toBeNull();
  await leave();
  await enter('9800000200');
  await visit('/second-yes');
  await tap('Yes, add them');
  await leave();
  await enter('9800000001');
  expect(screen.getByText('New in your home: Nila')).toBeTruthy();
  expect(screen.getByText('Not right? Call Mr Das')).toBeTruthy();
});

test('the gate phone: a new number needs two, and a lost one is signed out by one', async () => {
  await signIn('9800000002');
  await visit('/guards');
  await fireEvent.press(screen.getByText('Phone at Gate 1'));
  await tap('This phone is lost');
  expect(screen.getByText('Sign out the phone at Gate 1?')).toBeTruthy();
  await pass(1);
  await tap('Yes, sign out');
  await pass(1);
  await tap('Change phone number');
  await type('9811111111');
  await tap('Next');
  await tap('Yes, change it');
  expect(screen.getByText('Gate 1 keeps the old number for now')).toBeTruthy();
  await leave();
  await enter('9800000200');
  await visit('/second-yes');
  expect(screen.getByText('Should Gate 1 have a new number?')).toBeTruthy();
  await tap('Yes, change it');
  await leave();
  await enter('9811111111');
  expect(screen).toHavePathname('/duty');
});

test('joining the committee: one member asks, another from a different flat agrees', async () => {
  await signIn('9800000001');
  await visit('/join');
  expect(screen).toHavePathname('/home');
  await leave();

  await enter('9800000002');
  await visit('/join'); // Nothing to answer.
  expect(screen).toHavePathname('/work');
  expect(screen.queryByText('New committee members')).toBeNull();
  await visit('/resident?id=p6');
  await tap('Put on the committee');
  await pass(1);
  await tap('Yes, ask the committee');
  expect(screen.getByText('Dev joins the committee when another member, from another flat, agrees.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Put on the committee' })).toBeNull();
  await pass(1);
  await tap('Take this request back');
  await pass(1);
  await tap('Put on the committee');
  await pass(1);
  await tap('Yes, ask the committee');
  await visit('/join'); // Not for the one who asked.
  expect(screen).toHavePathname('/work');

  await visit('/residents');
  await pass(1);
  await tap('Add a person');
  await fireEvent.changeText(screen.getByLabelText('Their name'), 'Nila');
  await tap('Next');
  await tap('Committee');
  await tap('Block A');
  await type('103');
  await tap('Next');
  await pass(1);
  await tap('Owner');
  await type('9811111111');
  await tap('Add');
  expect(screen.getByText('Nila is not added yet')).toBeTruthy();
  expect(screen.getByText('After that, the committee is asked whether they should join it.')).toBeTruthy();
  await leave();

  await enter('9800000200');
  await visit('/committee');
  await fireEvent.press(screen.getByText('New people and numbers'));
  await tap('Yes, add them');
  expect(screen.getByText('Now the committee is asked whether they should join it.')).toBeTruthy();
  await visit('/committee');
  expect(screen.getByText('2 to answer')).toBeTruthy();
  await fireEvent.press(screen.getByText('New committee members'));
  expect(screen.getByText('Should Dev join the committee?')).toBeTruthy();
  expect(screen.getByText('Anita asked for this on 23 December.')).toBeTruthy();
  await tap('Yes, they should join');
  expect(screen.getByText('Dev is on the committee')).toBeTruthy();
  await pass(1);
  await tap('Next');
  await pass(1);
  expect(screen.getByText('Should Nila join the committee?')).toBeTruthy();
  await tap('No, they should not');
  expect(screen.getByText('Nila stays a resident')).toBeTruthy();
  await pass(1);
  await tap('Done');
  expect(screen).toHavePathname('/work');
  await leave();

  await enter('9811111111');
  await visit('/committee');
  expect(screen).toHavePathname('/home');
  await leave();
  await enter('9800000202');
  await visit('/committee');
  expect(screen).toHavePathname('/committee');
});

test('a new number: read back, then the old one stops working', async () => {
  await signIn('9800000001');
  await visit('/resident-phone?id=p1');
  expect(screen).toHavePathname('/home');
  await leave();

  await enter('9800000002');
  await visit('/resident-phone?id=p4'); // Not another member's.
  expect(screen).toHavePathname('/residents');
  await visit('/resident?id=p5');
  await tap('Change phone number');
  await type('98111');
  await tap('Next');
  expect(screen.getByText('The phone number needs 10 digits.')).toBeTruthy();
  await tap('Clear');
  await type('9800000001');
  await tap('Next');
  expect(screen.getByText('This number is already on the list.')).toBeTruthy();
  await tap('Clear');
  await type('9811111112');
  await tap('Next');
  expect(screen.getByText('98111\u00a011112')).toBeTruthy();
  await tap('No, type it again');
  await tap('Clear');
  await type('9811111111');
  await tap('Next');
  await tap('Yes, change it');
  expect(screen.getByText('Omar keeps the old number for now')).toBeTruthy();
  await pass(1);
  await tap('Done');
  await leave();
  await enter('9800000200');
  await visit('/second-yes');
  await tap('Yes, change it');
  expect(screen.getByText('Omar has a new number')).toBeTruthy();
  await leave();
  await enter('9800000002');

  // If he moves out later, the money to pay back shows the new number.
  await visit('/resident?id=p5');
  await tap('They have moved out');
  await pass(1);
  await tap('Yes, they have moved out');
  await visit('/pay-back?id=c1');
  expect(screen.getByText(/98111 11111/)).toBeTruthy();

  // Their own number: sign in again with it.
  await visit('/resident?id=p2');
  await pass(1);
  await tap('Change phone number');
  await type('9811111113');
  await tap('Next');
  await tap('Yes, change it');
  await pass(1);
  await tap('Sign in again');
  expect(screen).toHavePathname('/');
  await tap('English');
  await type('9800000002');
  await tap('Send me a code');
  expect(screen.getByText(/not on the society’s list/)).toBeTruthy();
  await tap('Clear');
  await type('9811111113');
  await tap('Send me a code');
  await type('123456');
  await tap('Sign in');
  await visit('/committee');
  expect(screen).toHavePathname('/committee');
});

test('taking someone off the committee, once enough members are left', async () => {
  await signIn('9800000002');
  await visit('/resident?id=p4');
  expect(screen.getByText('Only Mr Das can change their number while they are on the committee.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Change phone number' })).toBeNull();
  expect(screen.getByText(/^Two committee members from different flats must always stay/)).toBeTruthy();
  for (const name of ['Take off the committee', 'They have moved out']) expect(screen.queryByRole('button', { name })).toBeNull();
  await visit('/resident?id=p6');
  await tap('Put on the committee');
  await pass(1);
  await tap('Yes, ask the committee');
  await leave();
  await enter('9800000200');
  await visit('/join');
  await tap('Yes, they should join');
  await leave();
  await enter('9800000002');
  await visit('/resident?id=p4');
  await tap('Take off the committee');
  await pass(1);
  await tap('Yes, take them off');
  await pass(1);
  expect(button('Change phone number')).toBeTruthy();
  expect(button('Put on the committee')).toBeTruthy();
  await leave();
  await enter('9800000200');
  await visit('/committee');
  expect(screen).toHavePathname('/home');
});

test('moving out: the phone closes, and credit is paid back', async () => {
  await signIn('9800000001');
  for (const path of ['/visitor-days', '/residents', '/resident?id=p5', '/pay-backs', '/pay-back?id=c1']) {
    await visit(path);
    expect(screen).toHavePathname('/home');
  }
  await leave();

  await enter('9800000002');
  await visit('/work');
  expect(screen.queryByText('Money to pay back')).toBeNull();
  await fireEvent.press(screen.getByText('People'));
  await fireEvent.press(screen.getByText('Anita, B-203'));
  expect(screen.queryByRole('button', { name: 'They have moved out' })).toBeNull();
  await tap('Go back');
  await fireEvent.changeText(screen.getByLabelText('Find a name or flat'), 'a-301');
  await fireEvent.press(screen.getByText('Kabir, A-301'));
  await tap('They have moved out');
  expect(screen.getByText('A-301 still owes ₹5,000. That stays with the flat.')).toBeTruthy();
  await tap('No, they still live here');
  await visit('/resident?id=p5');
  await tap('They have moved out');
  await tap('Yes, they have moved out');
  await tap('Yes, they have moved out'); // Too soon after the first tap to count twice.
  await pass(1);
  if (screen.queryByRole('button', { name: 'Yes, they have moved out' })) await tap('Yes, they have moved out');
  expect(screen.getByText('Omar has moved out')).toBeTruthy();
  await pass(1);
  await tap('See what to pay back');
  await fireEvent.press(screen.getByText('Omar, A-102'));
  await tap('I have paid it back');
  await pass(1);
  expect(screen.queryByRole('button', { name: 'Yesterday' })).toBeNull(); // They left today.
  await tap('Today');
  expect(screen.getByText('₹1,000 is paid back to Omar')).toBeTruthy();
  await pass(1);
  await tap('That is wrong. It is not paid yet');
  expect(screen.getByText('Pay ₹1,000 back to Omar')).toBeTruthy();
  await pass(1);
  await tap('I have paid it back');
  await pass(1);
  await tap('Today');
  await leave();

  // Residents see the amount, not whose it was.
  await enter('9800000001');
  await visit('/accounts');
  await fireEvent.press(screen.getByText('Credit paid back'));
  expect(screen.getByText('December, ₹1,000')).toBeTruthy();
  expect(screen.queryByText(/Omar|A-102/)).toBeNull();
  await leave();

  await tap('English');
  await type('9800000201');
  await tap('Send me a code');
  expect(screen.getByText(/not on the society’s list/)).toBeTruthy();
});

test('the community hall: turned on, asked for, answered', async () => {
  await signIn('9800000001');
  expect(screen.queryByText('Community hall')).toBeNull();
  for (const path of ['/hall', '/hall-day', '/hall-ask?date=2027-01-10&part=morning&reason=Birthday', '/settings', '/settings-hall', '/work']) {
    await visit(path);
    expect(screen).toHavePathname('/home');
  }
  await leave();

  await enter('9800000002');
  await visit('/committee');
  await fireEvent.press(screen.getByText('Committee work'));
  await fireEvent.press(screen.getByText('App settings'));
  await fireEvent.press(screen.getByText('Community hall'));
  await tap('Turn it on');
  await tap('Change the charge');
  await tap('Use this amount');
  expect(screen.getByText('Please write the amount.')).toBeTruthy();
  await type('2000');
  await tap('Use this amount');
  expect(screen.getByText('One booking costs ₹2,000.')).toBeTruthy();
  await leave();

  await enter('9800000001');
  await fireEvent.press(screen.getByText('Community hall'));
  await tap('Ask for a day');
  expect(button('22 December')).toBeDisabled();
  await tap('January');
  await tap('10 January');
  await tap('Evening');
  await tap('Family function');
  expect(screen.getByText(/4:00 in the afternoon to 10:00 in the evening/)).toBeTruthy();
  await tap('Send the request');
  expect(screen.getByText('Your request is sent')).toBeTruthy();
  await pass(1);
  await tap('Done');
  expect(screen.getByText('Waiting for an answer')).toBeTruthy();
  await leave();

  await enter('9800000002');
  await visit('/committee');
  expect(screen.getAllByText('1 to answer')).toHaveLength(2); // The hall, and one broken thing.
  await visit('/hall');
  await fireEvent.press(screen.getByText('10 January, Evening'));
  expect(screen.getByText(/B-402, Sarah/)).toBeTruthy();
  await tap('Yes, book it');
  expect(screen.getByText('Booked')).toBeTruthy();
  await visit('/hall-time?date=2027-01-10');
  expect(button('Evening')).toBeDisabled();
  expect(button('Whole day')).toBeDisabled();
  await tap('Morning');
  await tap('Meeting');
  await tap('Send the request');
  await leave();

  await enter('9800000001');
  expect(screen.getByText('Booked')).toBeTruthy();
  await visit('/hall');
  expect(screen.getByText('10 January, Morning')).toBeTruthy(); // Anita's, without her name.
  expect(screen.queryByText(/Anita|B-203/)).toBeNull();
  await visit('/hall-request?id=h2');
  expect(screen).toHavePathname('/hall');
  await fireEvent.press(screen.getByText('10 January, Evening'));
  await tap('Cancel it');
  await pass(1);
  await tap('Yes, cancel it');
  expect(screen.getByText('Cancelled')).toBeTruthy();
  await visit('/hall-day');
  await tap('January');
  expect(button('10 January')).toBeEnabled();
});

test('safety: everyone sees it, the committee is alerted and renews it', async () => {
  const dial = jest.spyOn(Linking, 'openURL').mockImplementation(async () => {});
  await signIn('9800000001');
  await fireEvent.press(screen.getByText('Safety'));
  await tap('Any emergency: call 112');
  expect(dial).toHaveBeenCalledWith('tel:112');
  expect(screen.getByText('The date passed on 19 December 2026')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Add a safety check' })).toBeNull();
  await visit('/safety-item?id=f1');
  expect(screen).toHavePathname('/home');
  await leave();

  await enter('9800000002');
  await visit('/committee');
  expect(screen.getByText('A safety date has passed')).toBeTruthy();
  await tap('See safety');
  await fireEvent.press(screen.getByText('Block A, ground floor'));
  await tap('It is done. Write the new date');
  await type('31022028');
  await tap('Save the date');
  expect(screen.getByText('Write the day, month and year, 8 digits in all.')).toBeTruthy();
  await tap('Clear');
  await type('23122026');
  await tap('Save the date');
  expect(screen.getByText('The new date must be after today.')).toBeTruthy();
  await tap('Clear');
  await type('20122027');
  expect(screen.getByText('20 December 2027')).toBeTruthy();
  await tap('Save the date');
  expect(screen).toHavePathname('/safety');
  expect(screen.getByText('Due by 20 December 2027')).toBeTruthy();

  await tap('Add a safety check');
  await tap('Generator');
  await tap('Next');
  expect(screen.getByText('Write where it is.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Place, such as the block and floor'), 'Basement');
  await tap('Next');
  await type('01012026');
  await tap('Save the date');
  await fireEvent.press(screen.getByText('Basement'));
  await tap('Take off the list');
  await pass(1);
  await tap('Yes, take it off');
  expect(screen.queryByText('Basement')).toBeNull();
  await visit('/committee');
  expect(screen.getByText('A safety date is close')).toBeTruthy();
  dial.mockRestore();
});

test('fire safety: everyone sees where it stands, and the committee fills in what is missing', async () => {
  await signIn('9800000001');
  await fireEvent.press(screen.getByText('Safety'));
  await fireEvent.press(screen.getByText('Fire safety'));
  expect(screen.getByText('Needs attention')).toBeTruthy();
  for (const line of ['Out of date: 1', 'Not written down: 3', '2 on the list. The first date:', 'The date passed on 19 December 2026']) expect(screen.getByText(line)).toBeTruthy();
  expect(screen.getByText(/^Valid until/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Fire drill/ })).toBeNull();
  await visit('/fire-part?kind=Fire drill');
  expect(screen).toHavePathname('/home');
  await leave();

  await enter('9800000002');
  await visit('/work');
  await fireEvent.press(screen.getByText('Fire safety'));
  await tap('Fire pump and hoses. Nothing written down yet');
  await tap('This building does not need it');
  expect(screen.getByText(/^Everyone sees/)).toBeTruthy();
  await tap('It is needed after all'); // Under the finger: not taken.
  expect(screen.getByText(/^Everyone sees/)).toBeTruthy();
  await tap('Go back');
  expect(screen.getByText('The committee says it is not needed here')).toBeTruthy();
  expect(screen.getByText('Not written down: 2')).toBeTruthy();

  await tap('Fire drill. Nothing written down yet');
  await tap('Write the date');
  await tap('The whole society');
  await type('10062027');
  await tap('Save the date');
  expect(screen).toHavePathname('/fire');
  await tap('Stairs and exits. Nothing written down yet');
  await tap('Write the date');
  await fireEvent.changeText(screen.getByLabelText('Place, such as the block and floor'), 'Block A');
  await tap('Next');
  await type('10062027');
  await tap('Save the date');
  expect(screen.queryByText(/^Not written down/)).toBeNull();

  await tap('Fire extinguisher, 2 on the list. The first date:. The date passed on 19 December 2026');
  await fireEvent.press(screen.getByText('Block A, ground floor'));
  await tap('It is done. Write the new date');
  await type('20122027');
  await tap('Save the date');
  expect(screen).toHavePathname('/fire');
  expect(screen.getByText('Everything is in date')).toBeTruthy();
  expect(screen.getByText('Date is close: 1')).toBeTruthy();

  await fireEvent.press(screen.getByText(/^Valid until/));
  await fireEvent.press(screen.getByText('The whole society'));
  expect(screen.getByText(/alerted 60 days before/)).toBeTruthy();
  await tap('We have a new one. Write its last day');
  expect(screen.getByText('The last day printed on it.')).toBeTruthy();
});

test.each(['as', 'bn', 'hi'] as const)('%s: no English is left on any screen', async (language) => {
  const seen: string[] = [];
  const read = (node: unknown): void => {
    if (typeof node === 'string') seen.push(node);
    else if (Array.isArray(node)) node.forEach(read);
    else if (node && typeof node === 'object') read((node as { children?: unknown }).children);
  };
  const look = () => read(screen.toJSON());
  // Names, flats, and the language question, which is always asked in all four languages.
  const society = newSetup().people.map((p) => p.name).join('|');
  const names = new RegExp(`Choose your language|No water on[^…]*(?:…|before\\.)|Block A, ground floor|Block C, sixth floor|Block B, lift room|Terrace, Block A|All blocks|Meter room|Basement|Block B, third floor stairs|Palm Court|palmcourt@bank|${society}|Sarah|Anita|Dev|Mitali|dev@okbank|Arun|Ramesh|Bikram|Priya|Dipak|Meera|Kabir|Rina|Omar|Tapan|Nilima|Lakshmi|Jonali|Ajoy|Jatin|Bipul|Green View|Mina|Supabase|Google|Nestly|Mr Das|WhatsApp|UPI ID|UPI|\\bPIN\\b|GV-|PC-|English|Language|[ABC]-\\d+|\\b[ABC]\\b`, 'g');
  const t = await signIn('9800000001', language);
  look();
  await tap(t('See who it is'));
  look();
  await tap(t('Do not let in'));
  look();
  await tap(t('Done'));
  look();
  await fireEvent.press(screen.getByText(t('I am expecting someone')));
  look();
  await tap(t('Delivery'));
  look();
  await tap(t('Courier or post'));
  look();
  await tap(t('Keep it at the gate'));
  look();
  await tap(t('Done'));
  await visit('/coming');
  await tap(t('Cab'));
  await tap(t('Let this cab in'));
  look();
  await type('4821');
  await tap(t('Let this cab in'));
  look();
  await tap(t('It is not coming'));
  look();
  await visit('/coming');
  await tap(t('Guest'));
  await tap(t('Make a gate code'));
  look();
  await fireEvent.changeText(screen.getByLabelText(t('Their name')), 'Omar');
  await tap(t('Make a gate code'));
  await tap(t('Send it on WhatsApp'));
  look();
  await tap(t('Cancel this code'));
  look();
  await pass(1);
  await tap(t('No, keep it'));
  await tap(t('Done'));
  await fireEvent.press(screen.getByText(t('I am expecting someone')));
  look();
  await tap(t('Go back'));
  await visit('/me');
  look();
  await tap(t('Privacy'));
  look();
  await tap(t('I no longer agree'));
  look();
  await visit('/home');
  await tap(t('Emergency'));
  look();
  await tap(t('Add a family member to call'));
  look();
  await fireEvent.changeText(screen.getByLabelText(t('Their name')), 'Mina');
  await tap(t('Next'));
  look();
  await type('9833333333');
  await tap(t('Save'));
  look();
  await tap(t('Change the family member'));
  look();
  await tap(t('Take them off'));
  look();
  await pass(1);
  await tap(t('Yes, take them off'));
  look();
  await visit('/who-came');
  look();
  await tap(t('See older days'));
  look();
  await visit('/helpers');
  look();
  await fireEvent.press(screen.getByText('Lakshmi'));
  await act(async () => {});
  look();
  await tap(t('Yes, tell us'));
  look();
  await pass(1);
  await tap(t('Call {0}', 'Lakshmi'));
  look();
  await tap(t('See {0}', t('{0} November').trim()));
  look();
  await tap(t('They no longer come'));
  look();
  await pass(1);
  await tap(t('Yes, take them off'));
  look();
  await fireEvent.press(screen.getByText(t('Daily help')));
  look(); // Nobody on the list: straight to the question.
  await tap(t('Cook'));
  await tap(t('Next'));
  look();
  await fireEvent.changeText(screen.getByLabelText(t('Their name')), 'Omar');
  await tap(t('Next'));
  await tap(t('Add them'));
  look();
  await type('9800000309');
  await tap(t('Add them'));
  look();
  await tap(t('Go back'));
  for (const answer of ['Yes, it did', 'I am not sure'] as const) {
    await tap(t('I have already paid'));
    look();
    await tap(t('No, not yet'));
    await tap(t('Pay {0}', '₹5,000'));
    look();
    await tap(t('Pay {0}', '₹5,000'));
    look();
    await act(async () => router.back());
    look();
    await tap(t('Tell us'));
    await tap(t(answer));
    look();
    await tap(t('Done'));
    look();
    await visit('/pay');
    look();
    await tap(t('See my last receipt'));
    look();
    await screen.unmount();
    kept.clear();
    await signIn('9800000002', language);
  }
  await screen.unmount();
  kept.clear();
  await signIn('9800000202', language);
  await tap(t('See who it is'));
  look();
  await tap(t('Leave it at the gate'));
  look();
  await tap(t('Done'));
  look();
  await visit('/parcels');
  look();
  await tap(t('I have the parcel {0} brought', 'Ajoy'));
  look();
  await screen.unmount();
  kept.clear();
  await signIn('9800000002', language);
  await visit('/committee');
  look();
  await tap(t('Check now'));
  await tap(t('Yes, but a different amount'));
  await tap(t('Use this amount'));
  look();
  await pass(1);
  await type('9000');
  look();
  await tap(t('Use this amount'));
  look();
  await tap(t('Undo'));
  await pass(1);
  for (const answer of ['Yes, it is there', 'No, I cannot find it', 'Yes, it is there'] as const) {
    look();
    await tap(t(answer));
    await act(async () => void jest.advanceTimersByTime(1000));
  }
  look();
  await visit('/checked');
  look();
  await fireEvent.press(screen.getByRole('button', { name: new RegExp(t('Not found in the bank')) }));
  look();
  await pass(1);
  await tap(t('Yes, it is in the bank'));
  await pass(1);
  look();
  await fireEvent.press(screen.getAllByRole('button', { name: new RegExp(t('Found in the bank')) })[0]);
  look();
  await visit('/visitor-days');
  look();
  await visit('/dues');
  look();
  await tap(t('Remind {0} on WhatsApp', 'A-504'));
  look();
  await visit('/me');
  look();
  await screen.unmount();
  kept.clear();
  await signIn('9800000003', language);
  look();
  await tap('Ramesh');
  look();
  await type('1234');
  await tap(t('Start my shift'));
  look();
  await tap(t('New visitor'));
  look();
  await tap(t('Next'));
  look();
  await tap(t('Block {0}', 'C'));
  await tap(t('Next'));
  look();
  await type('204');
  await tap(t('Next'));
  look();
  await tap(t('Repair'));
  await tap(t('Next'));
  look();
  await fireEvent.changeText(screen.getByLabelText(t('Name')), 'Omar');
  await tap(t('Next'));
  look();
  await type('9811111111');
  await tap(t('Ask {0}', 'C-204'));
  look();
  await tap(t('Go back'));
  look();
  await tap(t('Open'));
  await pass(61);
  look();
  await tap(t('Call the flat'));
  look();
  await tap(t('No one answered'));
  look();
  await tap(t('Done'));
  await tap(t('Record that {0} has left', 'Priya'));
  look();
  await tap(t('Guest has a code'));
  for (const code of ['111111', '730164', '482913']) {
    await type(code);
    await tap(t('Check the code'));
    await pass(1);
    look();
    if (code !== '482913') await tap(t('Clear'));
  }
  await visit('/gate');
  await tap(t('New visitor'));
  await tap(t('Block {0}', 'C'));
  await type('204');
  await tap(t('Next'));
  await tap(t('Cab'));
  look();
  await tap(t('Next'));
  look();
  await type('4821');
  await tap(t('Next'));
  await fireEvent.changeText(screen.getByLabelText(t('Name')), 'Omar');
  look();
  await tap(t('Next'));
  await type('9811111111');
  await tap(t('Ask {0}', 'C-204'));
  look(); // The flat has said yes beforehand.
  await tap(t('Done'));
  look();
  await tap(t('New visitor'));
  await tap(t('Block {0}', 'C'));
  await type('204');
  await tap(t('Next'));
  await tap(t('Delivery'));
  look();
  await tap(t('Flipkart'));
  await fireEvent.changeText(screen.getByLabelText(t('Name')), 'Omar');
  await tap(t('Next'));
  await type('9811111111');
  await tap(t('Ask {0}', 'C-204'));
  await pass(61);
  await tap(t('Call the flat'));
  look();
  await tap(t('Leave it at the gate'));
  look();
  await tap(t('Done'));
  look();
  await visit('/visit-change');
  look();
  await fireEvent.press(screen.getByRole('button', { name: new RegExp(t('Parcel kept at the gate')) }));
  look();
  await visit('/gate');
  await pass(1);
  await tap(t('{0} has collected the parcel', 'C-204'));
  look();
  await pass(1);
  await tap(t('Water has come'));
  look();
  await pass(1);
  await tap(t('Water has stopped'));
  look();
  await visit('/gate-helpers');
  look();
  await tap(t('Record that {0} has come', 'Jonali'));
  look();
  await pass(1);
  await tap(t('No, they do not'));
  look();
  await pass(1);
  await tap(t('Record that {0} has come', 'Lakshmi'));
  look();
  await visit('/gate');
  look();
  await visit('/gate-helpers');
  await tap(t('Record that {0} has left', 'Lakshmi'));
  look();
  // A flat calls back, then changes its answer once more.
  await visit('/visit-change');
  look();
  for (const yes of ['Yes, do not let them in', 'Yes, let them in'] as const) {
    await fireEvent.press(screen.getAllByRole('button', { name: /, [A-C]-\d+/ })[0]);
    look();
    await pass(1);
    await tap(t(yes));
    look();
    await tap(t('Done'));
    await visit('/visit-change');
    look();
  }
  await screen.unmount();
  kept.clear();
  await signIn('9800000004', language);
  await tap(t('Open Nestly to everyone'));
  look();
  await visit('/setup-flats');
  await tap(t('No. Call Nestly'));
  look();
  await tap(t('Yes, these are right'));
  await visit('/upi');
  await tap(t('Use this UPI ID'));
  look();
  await fireEvent.changeText(screen.getByLabelText('UPI ID'), 'palmcourt@bank');
  await tap(t('Use this UPI ID'));
  await visit('/people');
  await tap(t('These are right'));
  look();
  await fireEvent.press(screen.getByText('Farida, A-101'));
  look();
  await tap(t('Go back'));
  await fireEvent.press(screen.getByText('Bimal, A-102'));
  look();
  await tap(t('Take off the list'));
  look();
  await tap(t('Undo'));
  await tap(t('Add a person'));
  await tap(t('Next'));
  look();
  await fireEvent.changeText(screen.getByLabelText(t('Their name')), 'Omar');
  await tap(t('Next'));
  look();
  await tap(t('Committee'));
  await tap(t('Next'));
  look();
  await tap(t('Block {0}', 'B'));
  await type('302');
  await tap(t('Next'));
  look();
  await tap(t('Owner'));
  look();
  await type('9800000102');
  await tap(t('Add'));
  look();
  await tap(t('Clear'));
  await type('9811111111');
  await tap(t('Add'));
  await fireEvent.changeText(screen.getByLabelText(t('Find a name or flat')), 'zzz');
  look();
  await tap(t('These are right'));
  look();
  await tap(t('Open Nestly to everyone'));
  await tap(t('Tell everyone on WhatsApp'));
  look();
  await tap(t('Done'));
  look();
  await visit('/committee');
  look();
  await tap(t('Check now'));
  look();
  await tap(t('No, change it'));
  await tap(t('Use this amount'));
  look();
  await type('4000');
  await tap(t('Use this amount'));
  for (let i = 0; i < 2; i++) {
    await pass(1);
    look();
    await tap(t('Yes, it is right'));
  }
  look();
  await tap(t('Done'));
  look();
  await tap('ভাষা / भाषा / Language');
  look();
  await tap(t('Sign out'));
  await enter('9811111111', language);
  await visit('/committee');
  look();
  await tap(t('Check now'));
  look();
  await tap(t('Yes, it is right'));
  look();
  await tap(t('Monthly bills'));
  look();
  await tap(t('Change the amount'));
  await tap(t('Use this amount'));
  look();
  await tap(t('Go back'));
  await tap(t('Send {0} bills', '24'));
  look();
  await pass(1);
  await tap(t('Done'));
  look();
  await visit('/pay');
  look();
  await tap(t('Go back'));
  await tap('ভাষা / भाषा / Language');
  await tap(t('Sign out'));
  await enter('9800000103', language);
  await visit('/pay');
  look();
  const switchTo = async (phone: string) => {
    await visit('/me');
    await tap(t('Sign out'));
    await enter(phone, language);
  };
  await tap(t('Pay {0}', '₹8,000'));
  await tap(t('I am not sure'));
  for (const answer of ['No, I cannot find it', 'Yes, it is there'] as const) {
    await switchTo('9811111111');
    await visit('/committee');
    look();
    await tap(t('Check now'));
    look();
    await tap(t(answer));
    look();
    await tap(t('Done'));
    look();
    await switchTo('9800000103');
    look();
    if (answer === 'Yes, it is there') continue;
    await tap(t('See what to do'));
    look();
    await tap(t('The money left. Look again'));
  }
  await visit('/receipt');
  look();
  await switchTo('9811111111');
  await visit('/pay');
  await tap(t('Pay {0}', '₹4,000'));
  await tap(t('Yes, it did'));
  await visit('/committee');
  look();
  await switchTo('9800000002');
  await visit('/work');
  look();
  await visit('/settings');
  look();
  await visit('/settings-tenants');
  look();
  await tap(t('Turn it on'));
  look();
  await tap(t('Turn it off'));
  await visit('/settings-hall');
  look();
  await tap(t('Turn it on'));
  look();
  await tap(t('Change the charge'));
  await tap(t('Use this amount'));
  look();
  await type('2000');
  await tap(t('Use this amount'));
  look();
  for (const part of ['Morning', 'Evening'] as const) {
    await visit('/hall-day');
    look();
    await tap(t('{0} December', '24'));
    look();
    await tap(t(part));
    look();
    await tap(t('Birthday'));
    look();
    await tap(t('Send the request'));
    look();
    if (part === 'Morning') await switchTo('9800000001');
  }
  await visit('/hall');
  look();
  await visit('/hall-day');
  look();
  await visit('/hall-request?id=h2');
  look();
  await tap(t('Cancel it'));
  look();
  await switchTo('9800000002');
  await visit('/settings-hall');
  look();
  for (const path of ['/committee', '/work', '/hall', '/hall-request?id=h2']) {
    await visit(path);
    look();
  }
  await tap(t('Yes, book it'));
  look();
  await switchTo('9800000202');
  for (const path of ['/me', '/moving-who', '/moving-day?who=me', '/moving-day?who=all']) {
    await visit(path);
    look();
  }
  await pass(1);
  await tap(t('Another day'));
  await type('01012020');
  await tap(t('Next'));
  look();
  await visit('/moving-pay?who=all&on=2026-12-23');
  await tap(t('Next'));
  look();
  await fireEvent.changeText(screen.getByLabelText(t('Your UPI ID')), 'dev@okbank');
  await pass(1);
  await tap(t('Next'));
  look();
  await pass(1);
  await tap(t('Tell the committee'));
  look();
  await pass(5);
  await tap(t('We are not moving out'));
  look();
  await visit('/home');
  look();
  await switchTo('9800000002');
  for (const path of ['/committee', '/work', '/move-outs', '/resident?id=p6', '/resident?id=p2', '/move-out?id=m1']) {
    await visit(path);
    look();
  }
  await switchTo('9800000005');
  await visit('/moving-pay?who=me&on=2026-12-23');
  await pass(1);
  await tap(t('Go on without it'));
  look();
  await pass(1);
  await tap(t('Tell the committee'));
  look();
  await switchTo('9800000002');
  await visit('/move-out?id=m2');
  look();
  await tap(t('Yes, they have moved out'));
  look();
  for (const path of ['/water', '/water-times', '/water-time', '/water-time?part=In the evening', '/water-time?from=06:00', '/safety', '/fire', '/fire-part?kind=Fire certificate', '/fire-part?kind=Fire extinguisher', '/safety-item?id=f5', '/safety-place?kind=Fire certificate', '/safety-date?kind=Fire certificate&place=The whole society', '/fire-part?kind=Fire drill', '/fire-part?kind=Stairs and exits', '/safety-fire', '/safety-kind', '/safety-place?kind=Lift', '/safety-date?kind=Lift&place=Basement']) {
    await visit(path);
    look();
  }
  await tap(t('Save the date'));
  look();
  await visit('/fire-part?kind=Fire drill');
  await tap(t('This building does not need it'));
  look();
  await visit('/fire');
  look();
  await visit('/safety-date?id=f1');
  await type('01012026');
  await tap(t('Save the date'));
  look();
  await tap(t('Clear'));
  await type('01012028');
  await tap(t('Save the date'));
  look();
  await visit('/safety-item?id=f1');
  look();
  await tap(t('Take off the list'));
  look();
  await visit('/committee');
  look();
  for (const path of ['/problems-all', '/problem?id=b1', '/problem?id=b2']) {
    await visit(path);
    look();
  }
  await tap(t('Someone is coming to fix it'));
  look();
  await pass(1);
  await tap(t('It is fixed'));
  look();
  await visit('/problems');
  look();
  await tap(t('Report something new'));
  look();
  await tap(t('Cleaning'));
  look();
  await tap(t('A shared place'));
  await tap(t('Tell the committee'));
  look();
  await tap(t('Go back'));
  await tap(t('My flat'));
  jest.mocked(ImagePicker).requestCameraPermissionsAsync.mockResolvedValue({ granted: false } as never);
  await tap(t('Take a photo'));
  look();
  await pass(1);
  jest.mocked(ImagePicker).launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///1.jpg' }] } as never);
  await tap(t('Use a photo I have'));
  look();
  await pass(1);
  await tap(t('Tell the committee'));
  look();
  await visit('/problems');
  look();
  await visit('/problem?id=b3');
  look();
  await tap(t('It is fixed'));
  await pass(1);
  look();
  await tap(t('It is still broken'));
  look();
  await visit('/notices');
  look();
  await fireEvent.press(screen.getAllByRole('button', { name: t('Take it down') })[0]);
  look();
  await pass(1);
  await tap(t('Yes, take it down'));
  look();
  await tap(t('Write a notice'));
  await tap(t('Next'));
  look();
  await pass(1);
  await fireEvent.changeText(screen.getByLabelText(t('Your notice')), '1');
  await tap(t('Next'));
  look();
  await pass(1);
  await tap(t('Send to every flat'));
  look();
  await visit('/expense-amount');
  look();
  await tap(t('Next'));
  look();
  await type('5');
  await tap(t('Next'));
  look();
  await tap(t('Something else'));
  await tap(t('Next'));
  look();
  await fireEvent.changeText(screen.getByLabelText(t('In a few words')), '1');
  await tap(t('Next'));
  look();
  await tap(t('Another day'));
  look();
  await type('01012020');
  await tap(t('Next'));
  look();
  await tap(t('Go back'));
  await tap(t('Today'));
  look();
  await tap(t('Save the expense'));
  look();
  await pass(1);
  await tap(t('No, add a photo'));
  await tap(t('Use a photo I have'));
  look();
  await pass(1);
  await tap(t('Save the expense'));
  look();
  for (const path of ['/accounts', '/expense-report?month=2026-12', '/expense-report?month=2026-10', '/accounts?month=2026-10', '/expenses?month=2026-12&kind=Water tankers', '/expense?id=e1']) {
    await visit(path);
    look();
  }
  await tap(t('That was a mistake. Cancel it'));
  look();
  await pass(1);
  await tap(t('It was added twice'));
  look();
  await visit('/statements');
  look();
  await tap(t('Correct this balance'));
  look();
  await tap(t('Go back'));
  await visit('/statement-other?month=2026-11');
  look();
  await tap(t('Yes, there was more'));
  look();
  await type('5');
  await tap(t('Next'));
  await tap(t('Next'));
  look();
  await fireEvent.changeText(screen.getByLabelText(t('In a few words')), '1');
  await tap(t('Next'));
  look();
  await tap(t('No, it is different'));
  look();
  await tap(t('Go back'));
  await pass(1);
  await tap(t('Yes, publish it'));
  look();
  for (const path of ['/statements', '/statement?month=2026-11', '/expense?id=e2']) {
    await visit(path);
    look();
  }
  await tap(t('That was a mistake. Cancel it'));
  look();
  await visit('/guards');
  look();
  await tap(t('Add a guard'));
  look();
  await fireEvent.changeText(screen.getByLabelText(t('Their name')), 'Ramesh');
  await tap(t('Next'));
  look();
  await visit('/guards');
  await tap('Ramesh');
  look();
  await tap(t('Take off the list'));
  look();
  await pass(1);
  await tap(t('No, they stay on it'));
  await pass(1);
  await tap(t('Give a new secret number'));
  look();
  await visit('/residents');
  look();
  await tap(t('Add a person'));
  look();
  await fireEvent.changeText(screen.getByLabelText(t('Their name')), 'Omar');
  await tap(t('Next'));
  look();
  await tap(t('Resident'));
  look();
  await tap(t('Block {0}', 'A'));
  await type('301');
  await tap(t('Next'));
  look();
  await pass(1);
  await tap(t('Tenant'));
  look();
  await type('9811111119');
  await tap(t('Add'));
  look();
  await pass(1);
  await tap(t('Done'));
  await fireEvent.changeText(screen.getByLabelText(t('Find a name or flat')), 'zzz');
  look();
  await visit('/resident?id=p2');
  look();
  await visit('/resident?id=p6');
  await tap(t('Put on the committee'));
  look();
  await pass(1);
  await tap(t('Yes, ask the committee'));
  look();
  await visit('/resident?id=p9');
  await pass(1);
  await tap(t('Put on the committee'));
  await pass(1);
  await tap(t('Yes, ask the committee'));
  await visit('/me');
  await tap(t('Sign out'));
  await enter('9800000200', language);
  await visit('/committee');
  look();
  await visit('/work');
  look();
  await visit('/join');
  look();
  await tap(t('Yes, they should join'));
  look();
  await pass(1);
  await tap(t('Next'));
  await pass(1);
  await tap(t('No, they should not'));
  look();
  await visit('/me');
  await tap(t('Sign out'));
  await enter('9800000002', language);
  for (const [id, phone] of [['p9', '9811111117'], ['p2', '9811111118']]) {
    await visit(`/resident-phone?id=${id}`);
    look();
    await type(phone);
    await tap(t('Next'));
    look();
    await tap(t('Yes, change it'));
    look();
    await pass(1);
  }
  await visit('/resident?id=p4');
  look();
  await tap(t('Take off the committee'));
  look();
  await pass(1);
  await tap(t('No, they stay on it'));
  await visit('/pay-backs');
  look();
  for (const id of ['p8', 'p6', 'p7', 'p5']) {
    await visit(`/resident?id=${id}`);
    look();
    await pass(1);
    await tap(t('They have moved out'));
    look();
    await pass(1);
    await tap(t('Yes, they have moved out'));
    look();
  }
  await visit('/work');
  look();
  await visit('/pay-backs');
  look();
  await visit('/pay-back?id=c1');
  look();
  await tap(t('I have paid it back'));
  look();
  await pass(1);
  await tap(t('Today'));
  look();
  await visit('/pay-backs');
  look();
  await visit('/expenses?month=2026-12&kind=Credit paid back');
  look();
  expect(seen.length).toBeGreaterThan(80);
  expect(seen.filter((s) => /[A-Za-z]/.test(s.replace(names, '')))).toEqual([]);
}, 30_000); // It opens every screen, which can take longer than the usual 5 seconds.

test('moving out: a whole home says so, can take it back, and leaves only when the committee confirms it', async () => {
  await signIn('9800000202');
  await visit('/me');
  await tap('I am moving out');
  await tap('Everyone at home');
  await tap('Another day');
  await pass(1);
  await type('01072027');
  await tap('Next');
  expect(screen.getByText('Write a day from today to six months from now.')).toBeTruthy();
  await tap('Clear');
  await type('25122026');
  await pass(1);
  await tap('Next');
  await fireEvent.changeText(screen.getByLabelText('Your UPI ID'), 'not a upi id');
  await tap('Next');
  expect(screen.getByText('This UPI ID does not look right.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Your UPI ID'), 'dev@okbank');
  await pass(1);
  await tap('Next');
  expect(screen.getByText(/Everyone in B-104 is moving out Last day: 25 December 2026 Your UPI ID: dev@okbank/)).toBeTruthy();
  expect(screen.getByText('You have paid ₹500 too much. The society pays it back after you leave.')).toBeTruthy();
  await pass(1);
  await tap('Tell the committee');
  expect(screen).toHavePathname('/moving');
  await leave();

  // The other one at home sees it too, and takes it back. Then only she leaves.
  await enter('9800000203');
  await visit('/moving-who');
  expect(screen).toHavePathname('/moving');
  await tap('We are not moving out');
  await pass(1);
  await tap('Yes, take it back');
  expect(screen).toHavePathname('/home');
  expect(screen.queryByText('Moving out')).toBeNull();
  await visit('/moving-who');
  await tap('Only me');
  await tap('Today');
  await tap('Go on without it');
  expect(screen.getByText(/If someone stays who lived here then/)).toBeTruthy();
  await pass(1);
  await tap('Tell the committee');
  await leave();

  await enter('9800000002');
  await visit('/move-outs');
  await fireEvent.press(screen.getByText('Mitali, B-104'));
  expect(screen.getByText('Has Mitali moved out of B-104?')).toBeTruthy();
  await tap('Yes, they have moved out');
  expect(screen.getByText('They can no longer open Nestly.')).toBeTruthy(); // Dev stays, and so does the credit.
  await pass(1);
  await tap('Done');
  await leave();
  await enter('9800000202'); // Dev still signs in.
  expect(screen).toHavePathname('/home');
  await visit('/moving-pay?who=all&on=2026-12-25');
  await fireEvent.changeText(screen.getByLabelText('Your UPI ID'), 'dev@okbank');
  await tap('Next');
  await pass(1);
  await tap('Tell the committee');
  await leave();

  await enter('9800000002');
  await visit('/work');
  expect(screen.getByText('1 later')).toBeTruthy();
  await visit('/move-out?id=m2');
  expect(screen.getByText(/^You can confirm it from that day on/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Yes, they have moved out' })).toBeNull();
  await pass(2 * 24 * 60 * 60);
  await visit('/move-outs');
  await fireEvent.press(screen.getByText('Everyone in B-104'));
  await tap('Yes, they have moved out');
  expect(screen.getByText('Everyone has moved out of B-104')).toBeTruthy();
  await pass(1);
  await tap('See what to pay back');
  await fireEvent.press(screen.getByText('Dev, B-104'));
  expect(screen.getByText('Dev wrote this UPI ID: dev@okbank')).toBeTruthy();
  await leave();
  await tap('English');
  await type('9800000202');
  await tap('Send me a code');
  expect(screen.getByText(/not on the society’s list/)).toBeTruthy();
});

test('moving out: a committee member’s own request needs someone from another flat', async () => {
  await signIn('9800000002');
  await visit('/moving-who');
  await tap('Everyone at home');
  await tap('Today');
  await tap('Go on without it');
  expect(screen.getByText('₹5,000 due')).toBeTruthy();
  await pass(1);
  await tap('Tell the committee');
  await visit('/move-out?id=m1');
  expect(screen.getByText('Someone from another flat must confirm this.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Yes, they have moved out' })).toBeNull();
  await leave();
  await enter('9800000200');
  await visit('/move-out?id=m1');
  expect(screen.getByText(/^Two committee members from different flats must always stay/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Yes, they have moved out' })).toBeNull();
  await visit('/resident?id=p6');
  await tap('Put on the committee');
  await pass(1);
  await tap('Yes, ask the committee');
  await leave();
  await enter('9800000002');
  await visit('/join');
  await tap('Yes, they should join');
  await leave();
  await enter('9800000200');
  await visit('/move-out?id=m1');
  await tap('Yes, they have moved out');
  expect(screen.getByText('Everyone has moved out of B-203')).toBeTruthy();
  await leave();
  await enter('9800000001');
  for (const path of ['/move-outs', '/move-out?id=m1']) {
    await visit(path);
    expect(screen).toHavePathname('/home');
  }
});
